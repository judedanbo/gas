import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest'
import type { AdminSeasonalTheme, AdminSeasonalThemes } from '~/types/admin'

// The handler with its store mocked: these tests are about permissions,
// validation and the audit trail (the store has its own tests).
const mocks = vi.hoisted(() => ({ load: vi.fn(), save: vi.fn(), audit: vi.fn() }))

vi.mock('~/server/utils/seasonalThemeStore', () => ({
  loadSeasonalThemes: mocks.load,
  saveSeasonalTheme: mocks.save
}))

vi.mock('~/server/database', async () => ({
  getDatabase: vi.fn(),
  getPool: vi.fn(),
  schema: await vi.importActual('~/server/database/schema')
}))

// Keep the real createChangesObject; only the audit write is replaced.
vi.mock('~/server/utils/auditLogger', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/server/utils/auditLogger')>()),
  logAuditAction: mocks.audit
}))

// h3 auto-imported helpers — stub BEFORE the dynamic import below.
vi.stubGlobal('defineEventHandler', (h: unknown) => h)
vi.stubGlobal('readBody', async (event: { body?: unknown }) => event.body)
vi.stubGlobal('createError', (input: object) => Object.assign(new Error('h3'), input))

type Event = {
  method: string
  body?: unknown
  context: { auth: { user: { id: number; role: string } } }
}

let handler: (event: Event) => Promise<AdminSeasonalTheme & AdminSeasonalThemes>

beforeAll(async () => {
  handler = (await import('~/server/api/admin/seasonal-theme/index'))
    .default as unknown as typeof handler
})

const as = (role: string, method: string, body?: unknown): Event => ({
  method,
  body,
  context: { auth: { user: { id: 7, role } } }
})

const body: Record<string, unknown> & { effects: Record<string, unknown> } = {
  isEnabled: true,
  theme: 'christmas',
  startsAt: '2026-12-15T00:00:00.000Z',
  endsAt: '2027-01-07T00:00:00.000Z',
  effects: {
    snow: { enabled: true, pages: 'home' },
    lights: { enabled: true },
    greeting: { enabled: true }
  },
  greetingEn: "Season's Greetings",
  greetingAk: null,
  greetingLinkUrl: null
}

function storedRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 1,
    ...body,
    startsAt: new Date(body.startsAt as string),
    endsAt: new Date(body.endsAt as string),
    updatedBy: 7,
    updatedAt: new Date('2026-12-10T08:00:00.000Z'),
    ...overrides
  }
}

const launchBody = {
  ...body,
  theme: 'launch',
  startsAt: '2026-12-14T00:00:00.000Z',
  endsAt: '2026-12-28T00:00:00.000Z',
  effects: {
    snow: { enabled: false, pages: 'home' },
    lights: { enabled: false },
    confetti: { burst: true, continuous: false, pages: 'home' },
    bunting: { enabled: true },
    greeting: { enabled: true }
  },
  greetingEn: 'Welcome to the new website'
}

function launchRow(overrides: Record<string, unknown> = {}) {
  return storedRow({
    ...launchBody,
    id: 2,
    startsAt: new Date(launchBody.startsAt),
    endsAt: new Date(launchBody.endsAt),
    ...overrides
  })
}

beforeEach(() => {
  mocks.load.mockReset()
  mocks.save.mockReset()
  mocks.audit.mockReset()
})

describe('/api/admin/seasonal-theme', () => {
  it('shows a viewer every theme, with built-in defaults for those not yet saved', async () => {
    mocks.load.mockResolvedValue([])
    const { themes } = await handler(as('viewer', 'GET'))
    expect(themes.map((t) => [t.settings.theme, t.isStored, t.settings.isEnabled])).toEqual([
      ['christmas', false, false],
      ['launch', false, false]
    ])
  })

  it('returns both themes as saved', async () => {
    mocks.load.mockResolvedValue([launchRow(), storedRow()])
    const { themes } = await handler(as('viewer', 'GET'))
    expect(themes).toHaveLength(2)
    expect(themes[0]).toMatchObject({ isStored: true, settings: { theme: 'christmas' } })
    expect(themes[1]).toMatchObject({
      isStored: true,
      settings: { theme: 'launch', greetingEn: 'Welcome to the new website' }
    })
  })

  it('does not let a viewer save', async () => {
    await expect(handler(as('viewer', 'PUT', body))).rejects.toMatchObject({ statusCode: 403 })
    expect(mocks.save).not.toHaveBeenCalled()
  })

  it('refuses an invalid body with field errors', async () => {
    await expect(handler(as('editor', 'PUT', { ...body, greetingEn: '' }))).rejects.toMatchObject({
      statusCode: 400,
      data: { errors: { greetingEn: expect.any(String) } }
    })
    expect(mocks.save).not.toHaveBeenCalled()
  })

  it("saves an editor's first Christmas set-up and logs it as created, against row 1", async () => {
    mocks.load.mockResolvedValueOnce([]).mockResolvedValueOnce([storedRow()])
    const result = await handler(as('editor', 'PUT', body))
    expect(mocks.save).toHaveBeenCalledWith(
      expect.objectContaining({ theme: 'christmas', greetingEn: "Season's Greetings" }),
      7
    )
    expect(result.isStored).toBe(true)
    expect(result.settings.theme).toBe('christmas')
    expect(mocks.audit).toHaveBeenCalledWith(expect.anything(), 'create', 'seasonal_theme', 1, {
      after: result.settings
    })
  })

  it('saves only the launch, returns its entry and logs it against row 2', async () => {
    // Christmas is stored already; the launch has never been saved.
    mocks.load
      .mockResolvedValueOnce([storedRow()])
      .mockResolvedValueOnce([storedRow(), launchRow()])
    const result = await handler(as('editor', 'PUT', launchBody))
    expect(mocks.save).toHaveBeenCalledTimes(1)
    expect(mocks.save).toHaveBeenCalledWith(expect.objectContaining({ theme: 'launch' }), 7)
    expect(result).toMatchObject({ isStored: true, settings: { theme: 'launch' } })
    expect(result).not.toHaveProperty('themes')
    // Christmas's row being stored doesn't make this the launch's update.
    expect(mocks.audit).toHaveBeenCalledWith(expect.anything(), 'create', 'seasonal_theme', 2, {
      after: result.settings
    })
  })

  it("switches off, on save, effects the theme doesn't offer", async () => {
    mocks.load.mockResolvedValue([])
    const withSnow = {
      ...launchBody,
      effects: { ...launchBody.effects, snow: { enabled: true, pages: 'all' } }
    }
    await handler(as('editor', 'PUT', withSnow))
    expect(mocks.save.mock.calls[0][0].effects.snow.enabled).toBe(false)
  })

  it('logs only what changed on a later save', async () => {
    mocks.load
      .mockResolvedValueOnce([storedRow(), launchRow()])
      .mockResolvedValueOnce([storedRow(), launchRow({ isEnabled: false })])
    await handler(as('editor', 'PUT', { ...launchBody, isEnabled: false }))
    expect(mocks.audit).toHaveBeenCalledWith(expect.anything(), 'update', 'seasonal_theme', 2, {
      before: { isEnabled: true },
      after: { isEnabled: false }
    })
  })

  it('refuses other methods', async () => {
    await expect(handler(as('admin', 'DELETE'))).rejects.toMatchObject({ statusCode: 405 })
  })
})
