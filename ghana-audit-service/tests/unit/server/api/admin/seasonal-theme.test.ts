import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest'
import type { AdminSeasonalTheme } from '~/types/admin'

// The handler with its store mocked: these tests are about permissions,
// validation and the audit trail (the store has its own tests).
const mocks = vi.hoisted(() => ({ load: vi.fn(), save: vi.fn(), audit: vi.fn() }))

vi.mock('~/server/utils/seasonalThemeStore', () => ({
  loadSeasonalTheme: mocks.load,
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

let handler: (event: Event) => Promise<AdminSeasonalTheme>

beforeAll(async () => {
  handler = (await import('~/server/api/admin/seasonal-theme/index'))
    .default as unknown as typeof handler
})

const as = (role: string, method: string, body?: unknown): Event => ({
  method,
  body,
  context: { auth: { user: { id: 7, role } } }
})

const body = {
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
    startsAt: new Date(body.startsAt),
    endsAt: new Date(body.endsAt),
    updatedBy: 7,
    updatedAt: new Date('2026-12-10T08:00:00.000Z'),
    ...overrides
  }
}

beforeEach(() => {
  mocks.load.mockReset()
  mocks.save.mockReset()
  mocks.audit.mockReset()
})

describe('/api/admin/seasonal-theme', () => {
  it('shows a viewer the built-in defaults before the first save', async () => {
    mocks.load.mockResolvedValue(null)
    const result = await handler(as('viewer', 'GET'))
    expect(result.isStored).toBe(false)
    expect(result.settings.isEnabled).toBe(false)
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

  it("saves an editor's first set-up and logs it as created", async () => {
    mocks.load.mockResolvedValueOnce(null).mockResolvedValueOnce(storedRow())
    const result = await handler(as('editor', 'PUT', body))
    expect(mocks.save).toHaveBeenCalledWith(
      expect.objectContaining({ isEnabled: true, greetingEn: "Season's Greetings" }),
      7
    )
    expect(result.isStored).toBe(true)
    expect(mocks.audit).toHaveBeenCalledWith(expect.anything(), 'create', 'seasonal_theme', null, {
      after: result.settings
    })
  })

  it('logs only what changed on a later save', async () => {
    mocks.load
      .mockResolvedValueOnce(storedRow())
      .mockResolvedValueOnce(storedRow({ isEnabled: false }))
    await handler(as('editor', 'PUT', { ...body, isEnabled: false }))
    expect(mocks.audit).toHaveBeenCalledWith(expect.anything(), 'update', 'seasonal_theme', null, {
      before: { isEnabled: true },
      after: { isEnabled: false }
    })
  })

  it('refuses other methods', async () => {
    await expect(handler(as('admin', 'DELETE'))).rejects.toMatchObject({ statusCode: 405 })
  })
})
