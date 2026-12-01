import { describe, it, expect, beforeEach, vi } from 'vitest'
import {
  rememberUaSample,
  lookupUaSamples,
  UA_SAMPLE_MAX_LENGTH,
  __resetUaSamplesForTests
} from '../../../../server/utils/analytics/uaSamples'

const setSpy = vi.fn<(...args: unknown[]) => Promise<string | null>>()
const mgetSpy = vi.fn<(...keys: string[]) => Promise<(string | null)[]>>()

let mockRedisAvailable = false
vi.mock('../../../../server/utils/redis', () => ({
  getRedis: () => (mockRedisAvailable ? { set: setSpy, mget: mgetSpy } : null)
}))

const H = (c: string) => c.repeat(64)
const CHROME = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36'

describe('analytics/uaSamples', () => {
  beforeEach(() => {
    __resetUaSamplesForTests()
    mockRedisAvailable = false
    setSpy.mockReset().mockResolvedValue('OK')
    mgetSpy.mockReset()
    vi.useRealTimers()
  })

  describe('without Redis', () => {
    it('keeps one sample per hash in the process', async () => {
      rememberUaSample(H('a'), CHROME)
      rememberUaSample(H('b'), 'curl/8.5.0')
      const found = await lookupUaSamples([H('a'), H('b'), H('c')])
      expect(Object.fromEntries(found)).toEqual({ [H('a')]: CHROME, [H('b')]: 'curl/8.5.0' })
    })

    it('truncates to the column length', async () => {
      rememberUaSample(H('a'), 'x'.repeat(2000))
      const found = await lookupUaSamples([H('a')])
      expect(found.get(H('a'))).toHaveLength(UA_SAMPLE_MAX_LENGTH)
    })

    it('ignores an empty UA or hash', async () => {
      rememberUaSample(H('a'), '')
      rememberUaSample('', CHROME)
      expect((await lookupUaSamples([H('a'), ''])).size).toBe(0)
    })

    it('forgets samples after two days', async () => {
      vi.useFakeTimers()
      rememberUaSample(H('a'), CHROME)
      vi.advanceTimersByTime(2 * 24 * 60 * 60 * 1000 + 1)
      expect((await lookupUaSamples([H('a')])).size).toBe(0)
    })
  })

  describe('with Redis', () => {
    beforeEach(() => {
      mockRedisAvailable = true
    })

    it('stores a sample for two days under a per-hash key', () => {
      rememberUaSample(H('a'), CHROME)
      expect(setSpy).toHaveBeenCalledWith(`ua-sample:${H('a')}`, CHROME, 'EX', 172_800)
    })

    it('writes a given UA at most once an hour per process', () => {
      vi.useFakeTimers()
      rememberUaSample(H('a'), CHROME)
      rememberUaSample(H('a'), CHROME)
      expect(setSpy).toHaveBeenCalledTimes(1)
      vi.advanceTimersByTime(60 * 60 * 1000)
      rememberUaSample(H('a'), CHROME)
      expect(setSpy).toHaveBeenCalledTimes(2)
    })

    it('reads samples back in one round trip, skipping duplicates and misses', async () => {
      mgetSpy.mockResolvedValue([CHROME, null])
      const found = await lookupUaSamples([H('a'), H('b'), H('a')])
      expect(mgetSpy).toHaveBeenCalledWith(`ua-sample:${H('a')}`, `ua-sample:${H('b')}`)
      expect(Object.fromEntries(found)).toEqual({ [H('a')]: CHROME })
    })

    it('keeps the sample in the process when a Redis write fails', async () => {
      setSpy.mockRejectedValue(new Error('down'))
      rememberUaSample(H('a'), CHROME)
      await Promise.resolve()
      await Promise.resolve()
      mgetSpy.mockRejectedValue(new Error('down'))
      const found = await lookupUaSamples([H('a')])
      expect(found.get(H('a'))).toBe(CHROME)
    })
  })
})
