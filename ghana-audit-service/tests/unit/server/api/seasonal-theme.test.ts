import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest'
import type { SeasonalThemeResponse } from '~/types'

// The real handler on the real Drizzle query builder; only the MySQL driver is
// replaced. Rows come back as arrays in column order, as mysql2 sends them.
const mocks = vi.hoisted(() => ({
  rows: [] as unknown[][],
  fail: false,
  logError: vi.fn()
}))

vi.mock('~/server/database', async () => {
  const { drizzle } = await import('drizzle-orm/mysql-proxy')
  const db = drizzle(async () => {
    if (mocks.fail) throw new Error('connect ECONNREFUSED')
    return { rows: mocks.rows }
  })
  return {
    getDatabase: () => db,
    getPool: vi.fn(),
    schema: await vi.importActual('~/server/database/schema')
  }
})

vi.mock('~/server/utils/logger', () => ({ logError: mocks.logError }))

vi.stubGlobal('defineEventHandler', (handler: unknown) => handler)

let handler: () => Promise<SeasonalThemeResponse>

beforeAll(async () => {
  handler = (await import('~/server/api/seasonal-theme.get')).default as unknown as typeof handler
})

beforeEach(() => {
  mocks.rows = []
  mocks.fail = false
  mocks.logError.mockReset()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-20T12:00:00.000Z'))
})

afterEach(() => {
  vi.useRealTimers()
})

/** Christmas's row: id, is_enabled, theme, starts_at, ends_at, effects, greetings, link, updated_by, updated_at. */
function stored(isEnabled = 1): unknown[] {
  return [
    1,
    isEnabled,
    'christmas',
    '2026-12-15 00:00:00',
    '2027-01-07 00:00:00',
    // mysql2 hands JSON columns over already parsed
    {
      snow: { enabled: true, pages: 'home' },
      lights: { enabled: true },
      greeting: { enabled: true }
    },
    "Season's Greetings",
    null,
    null,
    3,
    '2026-12-10 08:00:00'
  ]
}

/** The launch's row, 14 – 28 December. */
function launch(isEnabled = 1): unknown[] {
  return [
    2,
    isEnabled,
    'launch',
    '2026-12-14 00:00:00',
    '2026-12-28 00:00:00',
    {
      confetti: { burst: true, continuous: false, pages: 'home' },
      bunting: { enabled: true },
      greeting: { enabled: true }
    },
    'Welcome to the new website',
    null,
    null,
    3,
    '2026-12-10 08:00:00'
  ]
}

describe('GET /api/seasonal-theme', () => {
  it('answers with the live theme', async () => {
    mocks.rows = [stored()]
    const { theme } = await handler()
    expect(theme).toMatchObject({
      key: 'christmas',
      season: 'christmas-2026',
      endsAt: '2027-01-07T00:00:00.000Z',
      snow: { pages: 'home' },
      lights: true
    })
    expect(theme?.greeting?.en).toBe("Season's Greetings")
  })

  it('answers with the launch while it and Christmas are both live', async () => {
    mocks.rows = [stored(), launch()]
    const { theme } = await handler()
    expect(theme).toMatchObject({
      key: 'launch',
      season: 'launch-2026',
      snow: null,
      lights: false,
      confetti: { burst: true, continuous: false, pages: 'home' },
      bunting: true
    })
    expect(theme?.greeting?.en).toBe('Welcome to the new website')
  })

  it('answers with Christmas once the launch has ended', async () => {
    vi.setSystemTime(new Date('2026-12-30T12:00:00.000Z'))
    mocks.rows = [stored(), launch()]
    expect((await handler()).theme?.key).toBe('christmas')
  })

  it('answers null before anything has been saved, and while switched off', async () => {
    expect(await handler()).toEqual({ theme: null })
    mocks.rows = [stored(0)]
    expect(await handler()).toEqual({ theme: null })
  })

  it('answers null, and logs, when the database cannot be read', async () => {
    mocks.fail = true
    expect(await handler()).toEqual({ theme: null })
    expect(mocks.logError).toHaveBeenCalledWith('seasonal-theme', expect.any(Error))
  })
})
