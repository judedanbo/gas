import { describe, it, expect, vi, beforeEach } from 'vitest'

import { loadSeasonalThemes, saveSeasonalTheme } from '~/server/utils/seasonalThemeStore'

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

const christmas = {
  isEnabled: true,
  theme: 'christmas' as const,
  startsAt: '2026-12-15T00:00:00.000Z',
  endsAt: null,
  effects: {
    snow: { enabled: true, pages: 'home' as const },
    lights: { enabled: true },
    confetti: { burst: false, continuous: false, pages: 'home' as const },
    bunting: { enabled: false },
    greeting: { enabled: false }
  },
  greetingEn: null,
  greetingAk: null,
  greetingLinkUrl: null
}

describe('seasonalThemeStore', () => {
  it("reads every theme's row, and gives none before the first save", async () => {
    expect(await loadSeasonalThemes()).toEqual([])
    expect(mocks.queries).toHaveLength(1)
    expect(mocks.queries[0].sql).toContain('from `seasonal_theme`')
    expect(mocks.queries[0].sql).not.toContain('where')
  })

  it('saves Christmas with a single upsert of its own row (1)', async () => {
    await saveSeasonalTheme(christmas, 7)
    expect(mocks.queries).toHaveLength(1)
    const [{ sql, params }] = mocks.queries
    expect(sql).toMatch(/^insert into `seasonal_theme`/)
    expect(sql).toContain('on duplicate key update')
    expect(params[0]).toBe(1)
    expect(params).toContain('christmas')
    expect(params).toContain(7)
  })

  it('saves the launch with a single upsert of its own row (2)', async () => {
    await saveSeasonalTheme({ ...christmas, theme: 'launch' }, 7)
    expect(mocks.queries).toHaveLength(1)
    const [{ sql, params }] = mocks.queries
    expect(sql).toContain('on duplicate key update')
    expect(params[0]).toBe(2)
    expect(params).toContain('launch')
  })
})
