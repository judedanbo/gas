import { describe, it, expect, vi, beforeEach } from 'vitest'

import { loadSeasonalTheme, saveSeasonalTheme } from '~/server/utils/seasonalThemeStore'

// The real store on the real Drizzle query builder; only the MySQL driver is
// replaced, and every statement it is sent is recorded.
const mocks = vi.hoisted(() => ({
  queries: [] as Array<{ sql: string; params: unknown[] }>
}))

vi.mock('~/server/database', async () => {
  const { drizzle } = await import('drizzle-orm/mysql-proxy')
  const db = drizzle(async (sql, params, method) => {
    mocks.queries.push({ sql, params })
    // A write gets mysql2's result header; a read gets no rows.
    return { rows: method === 'execute' ? [{ insertId: 1, affectedRows: 1 }] : [] }
  })
  return {
    getDatabase: () => db,
    getPool: vi.fn(),
    schema: await vi.importActual('~/server/database/schema')
  }
})

beforeEach(() => {
  mocks.queries = []
})

describe('seasonalThemeStore', () => {
  it('reads the one settings row, and gives null before the first save', async () => {
    expect(await loadSeasonalTheme()).toBeNull()
    expect(mocks.queries[0].sql).toContain('from `seasonal_theme`')
    expect(mocks.queries[0].params).toContain(1)
  })

  it('saves with a single upsert of row 1', async () => {
    await saveSeasonalTheme(
      {
        isEnabled: true,
        theme: 'christmas',
        startsAt: '2026-12-15T00:00:00.000Z',
        endsAt: null,
        effects: {
          snow: { enabled: true, pages: 'home' },
          lights: { enabled: true },
          confetti: { burst: false, continuous: false, pages: 'home' },
          bunting: { enabled: false },
          greeting: { enabled: false }
        },
        greetingEn: null,
        greetingAk: null,
        greetingLinkUrl: null
      },
      7
    )
    expect(mocks.queries).toHaveLength(1)
    const [{ sql, params }] = mocks.queries
    expect(sql).toMatch(/^insert into `seasonal_theme`/)
    expect(sql).toContain('on duplicate key update')
    expect(params[0]).toBe(1)
    expect(params).toContain(7)
  })
})
