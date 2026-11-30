import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  getPageContent,
  invalidatePageContentCache,
  loadPageContent,
  resetPageContent,
  savePageContent
} from '~/server/utils/pageContentStore'

// Per CLAUDE.md: vi.mock factories must use `function` declarations (hoisted).
const dbState = {
  rows: [] as Record<string, unknown>[],
  fail: false,
  queries: 0,
  writes: [] as Array<{ op: string; values?: Record<string, unknown>; inTransaction: boolean }>
}

function makeSelect() {
  const result = () => {
    dbState.queries++
    return dbState.fail ? Promise.reject(new Error('db down')) : Promise.resolve(dbState.rows)
  }
  const chain: Record<string, unknown> = {}
  chain.from = () => chain
  chain.where = () => result()
  return chain
}

function makeWriter(inTransaction: boolean) {
  return {
    delete: () => ({
      where: () => {
        dbState.writes.push({ op: 'delete', inTransaction })
        return Promise.resolve()
      }
    }),
    insert: () => ({
      values: (values: Record<string, unknown>) => ({
        onDuplicateKeyUpdate: () => {
          dbState.writes.push({ op: 'upsert', values, inTransaction })
          return Promise.resolve()
        }
      })
    })
  }
}

function makeDatabase() {
  return {
    select: () => makeSelect(),
    ...makeWriter(false),
    transaction: (run: (tx: unknown) => Promise<void>) => run(makeWriter(true))
  }
}

vi.mock('~/server/database', () => ({
  getDatabase: vi.fn(() => makeDatabase()),
  schema: { pageContent: { pageKey: 'page_key', locale: 'locale' } }
}))

function row(locale: string, content: unknown, updatedAt: string) {
  return { pageKey: 'the-service', locale, content, updatedAt: new Date(updatedAt) }
}

beforeEach(() => {
  invalidatePageContentCache()
  dbState.rows = [
    row('en', { title: 'The Service' }, '2026-11-01T09:00:00Z'),
    row('ak', { title: 'Adwumadeɛ No' }, '2026-11-20T09:00:00Z')
  ]
  dbState.fail = false
  dbState.queries = 0
  dbState.writes = []
})

describe('loadPageContent', () => {
  it('returns each stored language and the latest save time', async () => {
    const stored = await loadPageContent('the-service')
    expect(stored.translations).toEqual({
      en: { title: 'The Service' },
      ak: { title: 'Adwumadeɛ No' }
    })
    expect(stored.updatedAt?.toISOString()).toBe('2026-11-20T09:00:00.000Z')
  })

  it('reports a page nobody has saved as having nothing stored', async () => {
    dbState.rows = []
    expect(await loadPageContent('the-service')).toEqual({ translations: {}, updatedAt: null })
  })
})

describe('getPageContent', () => {
  it('answers from the cache until an admin change invalidates it', async () => {
    await getPageContent('the-service')
    await getPageContent('the-service')
    expect(dbState.queries).toBe(1)

    invalidatePageContentCache()
    await getPageContent('the-service')
    expect(dbState.queries).toBe(2)
  })

  it('caches each page separately', async () => {
    await getPageContent('the-service')
    await getPageContent('another-page')
    await getPageContent('the-service')
    expect(dbState.queries).toBe(2)
  })

  it('shares one load between concurrent callers', async () => {
    await Promise.all([getPageContent('the-service'), getPageContent('the-service')])
    expect(dbState.queries).toBe(1)
  })

  it('reads again once the cached copy is 30 seconds old', async () => {
    vi.useFakeTimers()
    try {
      await getPageContent('the-service')
      vi.advanceTimersByTime(29_000)
      await getPageContent('the-service')
      expect(dbState.queries).toBe(1)
      vi.advanceTimersByTime(2_000)
      await getPageContent('the-service')
      expect(dbState.queries).toBe(2)
    } finally {
      vi.useRealTimers()
    }
  })

  it('fails when the database is down and nothing is cached', async () => {
    // So a cached page render is never built from the built-in text by mistake.
    dbState.fail = true
    await expect(getPageContent('the-service')).rejects.toThrow('db down')
  })

  it('keeps serving the last good copy when a refresh fails', async () => {
    vi.useFakeTimers()
    try {
      await getPageContent('the-service')
      vi.advanceTimersByTime(31_000)
      dbState.fail = true
      const stored = await getPageContent('the-service')
      expect(stored.translations.en).toEqual({ title: 'The Service' })
    } finally {
      vi.useRealTimers()
    }
  })

  it('does not cache a load that an admin write overtook', async () => {
    const first = getPageContent('the-service')
    invalidatePageContentCache()
    await first
    await getPageContent('the-service')
    expect(dbState.queries).toBe(2)
  })
})

describe('savePageContent', () => {
  it('writes both languages in one transaction and drops the cache', async () => {
    await getPageContent('the-service')
    await savePageContent('the-service', { en: { title: 'A' }, ak: { title: 'B' } }, 7)

    expect(dbState.writes).toEqual([
      {
        op: 'upsert',
        inTransaction: true,
        values: { pageKey: 'the-service', locale: 'en', content: { title: 'A' }, updatedBy: 7 }
      },
      {
        op: 'upsert',
        inTransaction: true,
        values: { pageKey: 'the-service', locale: 'ak', content: { title: 'B' }, updatedBy: 7 }
      }
    ])
    await getPageContent('the-service')
    expect(dbState.queries).toBe(2)
  })

  it('removes the Akan version when none is given', async () => {
    await savePageContent('the-service', { en: { title: 'A' } }, null)
    expect(dbState.writes.map((write) => write.op)).toEqual(['upsert', 'delete'])
    expect(dbState.writes.every((write) => write.inTransaction)).toBe(true)
  })
})

describe('resetPageContent', () => {
  it('deletes the saved text and drops the cache', async () => {
    await getPageContent('the-service')
    await resetPageContent('the-service')
    expect(dbState.writes).toEqual([{ op: 'delete', inTransaction: false }])
    await getPageContent('the-service')
    expect(dbState.queries).toBe(2)
  })
})
