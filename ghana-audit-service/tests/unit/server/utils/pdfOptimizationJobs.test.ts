import { describe, it, expect, vi, beforeEach } from 'vitest'
import { getRedis } from '~/server/utils/redis'
import {
  createJob,
  effectiveJobState,
  flushJobMirrors,
  getJob,
  getJobAcrossInstances,
  interruptJob,
  sweepStalledJobs,
  subscribe,
  updateJob,
  pushEvent,
  RUNNING_STALL_TIMEOUT_MS,
  type JobState
} from '~/server/utils/pdfOptimizationJobs'
import { LONGEST_TOOL_TIMEOUT_MS } from '~/server/utils/pdfOptimizer'

// Per CLAUDE.md: vi.mock factories must use `function` declarations (hoisted).
vi.mock('~/server/utils/redis', () => ({
  getRedis: vi.fn(() => null)
}))

function makeFakeRedis() {
  const store = new Map<string, string>()
  return {
    store,
    client: {
      async set(key: string, value: string) {
        store.set(key, value)
        return 'OK'
      },
      async get(key: string) {
        return store.get(key) ?? null
      }
    }
  }
}

describe('pdfOptimizationJobs', () => {
  beforeEach(() => {
    vi.mocked(getRedis).mockReturnValue(null)
  })

  it('serves local jobs without Redis', async () => {
    const job = createJob('/pdf/reports/x.pdf', 1)
    expect(getJob(job.id)).toBe(job)
    await expect(getJobAcrossInstances(job.id)).resolves.toBe(job)
  })

  it('mirrors every mutation to Redis when configured', () => {
    const fake = makeFakeRedis()
    vi.mocked(getRedis).mockReturnValue(fake.client as never)

    const job = createJob('/pdf/reports/y.pdf', 2)
    updateJob(job.id, { status: 'running' })
    pushEvent(job.id, { phase: 'compress' } as never)

    const mirrored = fake.store.get(`gas:pdf-opt:${job.id}`)
    expect(mirrored).toBeTruthy()
    const parsed = JSON.parse(mirrored!)
    expect(parsed.status).toBe('running')
    expect(parsed.events).toHaveLength(1)
    // Seqs survive the JSON round-trip so remote consumers can dedupe.
    expect(parsed.events[0]).toEqual({ seq: 1, event: { phase: 'compress' } })
    expect(parsed.nextSeq).toBe(2)
  })

  it('stamps monotonically increasing seqs and keeps the highest after trimming', () => {
    const job = createJob('/pdf/reports/big.pdf', 4)
    for (let i = 0; i < 510; i++) {
      pushEvent(job.id, { phase: 'classify', page: i, totalPages: 510 } as never)
    }
    const state = getJob(job.id)!
    // Ring buffer caps at 500 — the oldest 10 are trimmed, seqs are stable.
    expect(state.events).toHaveLength(500)
    expect(state.events[0].seq).toBe(11)
    expect(state.events[state.events.length - 1].seq).toBe(510)
    for (let i = 1; i < state.events.length; i++) {
      expect(state.events[i].seq).toBe(state.events[i - 1].seq + 1)
    }
  })

  it('falls back to the Redis mirror for jobs owned by another instance', async () => {
    // The multi-replica production bug: the SSE GET lands on a pod whose local
    // map has never seen the job. The Redis mirror must satisfy the lookup.
    const fake = makeFakeRedis()
    vi.mocked(getRedis).mockReturnValue(fake.client as never)

    const remoteState = {
      id: 'remote-job-id',
      status: 'running',
      fileUrl: '/pdf/reports/z.pdf',
      reportId: 3,
      events: [{ seq: 1, event: { phase: 'inspect' } }],
      nextSeq: 2,
      startedAt: 1,
      updatedAt: 2
    }
    fake.store.set('gas:pdf-opt:remote-job-id', JSON.stringify(remoteState))

    expect(getJob('remote-job-id')).toBeUndefined()
    await expect(getJobAcrossInstances('remote-job-id')).resolves.toEqual(remoteState)
  })

  it('returns undefined when the job exists nowhere', async () => {
    const fake = makeFakeRedis()
    vi.mocked(getRedis).mockReturnValue(fake.client as never)
    await expect(getJobAcrossInstances('ghost')).resolves.toBeUndefined()
  })

  describe('shutdown', () => {
    it('interruptJob reports a queued or running job INTERRUPTED and releases its subscribers', () => {
      const queued = createJob('/pdf/reports/int-queued.pdf', 10)
      const running = createJob('/pdf/reports/int-running.pdf', 11)
      updateJob(running.id, { status: 'running' })
      const terminal = vi.fn()
      subscribe(running.id, ({ event }) => {
        if (event.phase === 'done') terminal()
      })

      expect(interruptJob(queued.id)).toBe(true)
      expect(interruptJob(running.id)).toBe(true)

      for (const job of [queued, running]) {
        expect(getJob(job.id)).toMatchObject({ status: 'error', errorCode: 'INTERRUPTED' })
      }
      expect(terminal).toHaveBeenCalledTimes(1)
    })

    it('interruptJob leaves a finished job with its outcome', () => {
      const done = createJob('/pdf/reports/int-done.pdf', 12)
      updateJob(done.id, { status: 'success' })
      const failed = createJob('/pdf/reports/int-failed.pdf', 13)
      updateJob(failed.id, { status: 'error', errorCode: 'HAS_BOOKMARKS' })

      expect(interruptJob(done.id)).toBe(false)
      expect(interruptJob(failed.id)).toBe(false)
      expect(interruptJob('unknown')).toBe(false)
      expect(getJob(done.id)?.status).toBe('success')
      expect(getJob(failed.id)?.errorCode).toBe('HAS_BOOKMARKS')
    })

    it('flushJobMirrors waits for the mirror writes still in flight', async () => {
      // A slow Redis: each write lands only when the test lets it.
      const pending: Array<() => void> = []
      const store = new Map<string, string>()
      vi.mocked(getRedis).mockReturnValue({
        set: (key: string, value: string) =>
          new Promise((resolve) =>
            pending.push(() => {
              store.set(key, value)
              resolve('OK')
            })
          )
      } as never)

      const job = createJob('/pdf/reports/flush.pdf', 14)
      interruptJob(job.id)
      let flushed = false
      const flushing = flushJobMirrors().then(() => (flushed = true))

      await Promise.resolve()
      expect(flushed).toBe(false)

      for (const land of pending) land()
      await flushing
      expect(JSON.parse(store.get(`gas:pdf-opt:${job.id}`)!)).toMatchObject({
        status: 'error',
        errorCode: 'INTERRUPTED'
      })
    })
  })

  describe('watchdog', () => {
    it('times out a running job with no recent activity', () => {
      const job = createJob('/pdf/reports/stalled.pdf', 5)
      updateJob(job.id, { status: 'running' })
      const state = getJob(job.id)!

      // Silent for as long as its slowest tool (Ghostscript on a 200 MB PDF)
      // may legitimately run: still alive.
      sweepStalledJobs(state.updatedAt + LONGEST_TOOL_TIMEOUT_MS)
      expect(state.status).toBe('running')

      sweepStalledJobs(state.updatedAt + RUNNING_STALL_TIMEOUT_MS + 60_000)

      expect(state.status).toBe('error')
      expect(state.errorCode).toBe('TIMEOUT')
      // Terminal event pushed so SSE subscribers are released.
      expect(state.events.at(-1)?.event.phase).toBe('done')
    })

    it('times out a queued job by total wait, not inactivity', () => {
      const job = createJob('/pdf/reports/queued-forever.pdf', 6)
      const state = getJob(job.id)!
      // Queued past the running-stall window but within the queue-wait cap —
      // must NOT be swept.
      sweepStalledJobs(state.startedAt + RUNNING_STALL_TIMEOUT_MS + 60_000)
      expect(state.status).toBe('queued')

      sweepStalledJobs(state.startedAt + 31 * 60_000)
      expect(state.status).toBe('error')
      expect(state.errorCode).toBe('QUEUE_TIMEOUT')
    })

    it('keeps a swept queued job that the scheduler runs later, through to its real outcome', () => {
      vi.useFakeTimers()
      try {
        const MIN = 60_000
        const job = createJob('/pdf/reports/waited-long.pdf', 9)

        // Waited 31 min behind other optimizations: the watchdog gives up...
        vi.advanceTimersByTime(31 * MIN)
        sweepStalledJobs(Date.now())
        expect(getJob(job.id)?.errorCode).toBe('QUEUE_TIMEOUT')

        // ...but the scheduler still runs it once a slot frees.
        vi.advanceTimersByTime(9 * MIN)
        updateJob(job.id, { status: 'running' })

        // Past the wipe the sweep armed: it must not be dropped mid-run, or
        // the upload pipeline reads getJob() === undefined as a failure.
        vi.advanceTimersByTime(30 * MIN)
        expect(getJob(job.id)?.status).toBe('running')

        updateJob(job.id, { status: 'success' })
        expect(getJob(job.id)?.status).toBe('success')

        // Finished jobs are still wiped one TTL after their final state.
        vi.advanceTimersByTime(30 * MIN)
        expect(getJob(job.id)).toBeUndefined()
      } finally {
        vi.useRealTimers()
      }
    })

    it('leaves active jobs alone', () => {
      const job = createJob('/pdf/reports/busy.pdf', 7)
      updateJob(job.id, { status: 'running' })
      const state = getJob(job.id)!
      sweepStalledJobs(state.updatedAt + 60_000)
      expect(state.status).toBe('running')
    })

    it('effectiveJobState turns a stalled deserialized state terminal without mutating it', () => {
      const remote: JobState = {
        id: 'dead-pod-job',
        status: 'running',
        fileUrl: '/pdf/reports/dead.pdf',
        reportId: 8,
        events: [],
        nextSeq: 1,
        startedAt: 0,
        updatedAt: 0
      }
      const effective = effectiveJobState(remote, RUNNING_STALL_TIMEOUT_MS + 60_000)
      expect(effective.status).toBe('error')
      expect(effective.errorCode).toBe('TIMEOUT')
      expect(remote.status).toBe('running')

      // Fresh state passes through untouched.
      expect(effectiveJobState(remote, 60_000)).toBe(remote)
    })
  })
})
