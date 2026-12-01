import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest'

// GET and PUT /api/admin/departments/[id] on the real Drizzle query builder:
// reads go through a stand-in MySQL driver that answers from the fixtures
// below, and the transaction's raw statements are recorded on a fake pool
// connection. What matters here is the "Entities Audited" list: the edit form
// gets it, a save replaces it, and a save that leaves it out (a form loaded
// before the field existed) keeps it.

const mocks = vi.hoisted(() => ({
  reads: [] as string[],
  writes: [] as Array<{ sql: string; params: unknown[] }>,
  rows: {} as Record<string, unknown[][]>,
  audit: vi.fn()
}))

vi.mock('~/server/database', async () => {
  const { drizzle } = await import('drizzle-orm/mysql-proxy')
  const db = drizzle(async (sql) => {
    mocks.reads.push(sql)
    const table = /from `(\w+)`/.exec(sql)?.[1] ?? ''
    return { rows: mocks.rows[table] ?? [] }
  })
  let insertId = 100
  const connection = {
    beginTransaction: async () => {},
    commit: async () => {},
    rollback: async () => {},
    release: () => {},
    execute: async (sql: string, params: unknown[]) => {
      mocks.writes.push({ sql: sql.replace(/\s+/g, ' ').trim(), params })
      return [{ insertId: insertId++ }, []]
    }
  }
  return {
    getDatabase: () => db,
    getPool: () => ({ getConnection: async () => connection }),
    schema: await vi.importActual('~/server/database/schema')
  }
})

vi.mock('~/server/utils/auditLogger', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/server/utils/auditLogger')>()),
  logAuditAction: mocks.audit
}))

// h3 auto-imported helpers — stub BEFORE the dynamic import below.
vi.stubGlobal('defineEventHandler', (h: unknown) => h)
vi.stubGlobal(
  'getRouterParam',
  (event: { params: Record<string, string> }, name: string) => event.params[name]
)
vi.stubGlobal('readBody', async (event: { body: unknown }) => event.body)
vi.stubGlobal('createError', (input: object) => Object.assign(new Error('h3'), input))

type Handler = (event: {
  method: string
  params: Record<string, string>
  body?: unknown
  context: { auth: { user: { role: string } } }
}) => Promise<Record<string, unknown>>

let handler: Handler

beforeAll(async () => {
  handler = (await import('~/server/api/admin/departments/[id]')).default as unknown as Handler
})

const DEPARTMENT_ID = 1
const STAMP = '2026-12-01 09:00:00'

beforeEach(() => {
  mocks.reads = []
  mocks.writes = []
  mocks.audit.mockReset()
  // Rows come back as arrays in the order of the table's columns.
  mocks.rows = {
    departments: [[DEPARTMENT_ID, 'central-government-audit', null, 0, STAMP, STAMP, null]],
    department_translations: [
      [10, DEPARTMENT_ID, 'en', 'Central Government Audit Department', null]
    ],
    department_functions: [],
    department_audited_entities: [
      [32, DEPARTMENT_ID, 1],
      [31, DEPARTMENT_ID, 0]
    ],
    department_audited_entity_translations: [
      [41, 31, 'en', 'Ministries'],
      [42, 31, 'ak', 'Asoɛfie'],
      [43, 32, 'en', 'Agencies']
    ]
  }
})

function call(method: 'GET' | 'PUT', body?: unknown) {
  return handler({
    method,
    params: { id: String(DEPARTMENT_ID) },
    body,
    context: { auth: { user: { role: 'editor' } } }
  })
}

const department = {
  slug: 'central-government-audit',
  displayOrder: 0,
  translations: { en: { name: 'Central Government Audit Department' } }
}

/** The transaction's statements on the audited-entity tables. */
function entityWrites() {
  return mocks.writes.filter(({ sql }) => sql.includes('department_audited_entit'))
}

describe('GET /api/admin/departments/[id]', () => {
  it('gives the edit form the entities audited, in order, in both languages', async () => {
    const result = await call('GET')
    expect(result.auditedEntities).toEqual([
      {
        id: 31,
        displayOrder: 0,
        translations: { en: { name: 'Ministries' }, ak: { name: 'Asoɛfie' } }
      },
      { id: 32, displayOrder: 1, translations: { en: { name: 'Agencies' } } }
    ])
  })

  it('gives an empty list when there are none', async () => {
    mocks.rows.department_audited_entities = []
    expect((await call('GET')).auditedEntities).toEqual([])
  })
})

describe('PUT /api/admin/departments/[id]', () => {
  it('replaces the list with the one sent, in its order', async () => {
    await call('PUT', {
      ...department,
      auditedEntities: [
        { displayOrder: 0, translations: { en: { name: 'Agencies' } } },
        {
          displayOrder: 1,
          translations: { en: { name: 'Ministries' }, ak: { name: 'Asoɛfie' } }
        }
      ]
    })

    expect(entityWrites()).toEqual([
      {
        sql: 'DELETE FROM department_audited_entities WHERE department_id = ?',
        params: [DEPARTMENT_ID]
      },
      {
        sql: 'INSERT INTO department_audited_entities (department_id, display_order) VALUES (?, ?)',
        params: [DEPARTMENT_ID, 0]
      },
      {
        sql: 'INSERT INTO department_audited_entity_translations (entity_id, locale, name) VALUES (?, ?, ?)',
        params: [expect.any(Number), 'en', 'Agencies']
      },
      {
        sql: 'INSERT INTO department_audited_entities (department_id, display_order) VALUES (?, ?)',
        params: [DEPARTMENT_ID, 1]
      },
      {
        sql: 'INSERT INTO department_audited_entity_translations (entity_id, locale, name) VALUES (?, ?, ?)',
        params: [expect.any(Number), 'en', 'Ministries']
      },
      {
        sql: 'INSERT INTO department_audited_entity_translations (entity_id, locale, name) VALUES (?, ?, ?)',
        params: [expect.any(Number), 'ak', 'Asoɛfie']
      }
    ])
    // Each name goes with the entity row inserted just before it.
    const [, first, firstName, second, secondEn, secondAk] = entityWrites()
    expect(first.sql).toContain('INSERT')
    expect(second.sql).toContain('INSERT')
    expect(secondEn.params[0]).toBe(secondAk.params[0])
    expect(firstName.params[0]).not.toBe(secondEn.params[0])
  })

  it('clears the list when an empty one is sent', async () => {
    await call('PUT', { ...department, auditedEntities: [] })
    expect(entityWrites()).toEqual([
      {
        sql: 'DELETE FROM department_audited_entities WHERE department_id = ?',
        params: [DEPARTMENT_ID]
      }
    ])
  })

  it('keeps the list when the request leaves it out', async () => {
    await call('PUT', department)
    expect(entityWrites()).toEqual([])
    expect(mocks.reads.some((sql) => sql.includes('department_audited_entities'))).toBe(false)
  })

  it('records the old and new list in the audit log', async () => {
    await call('PUT', {
      ...department,
      auditedEntities: [{ displayOrder: 0, translations: { en: { name: 'Agencies' } } }]
    })
    const [, action, entity, id, changes] = mocks.audit.mock.calls[0]
    expect([action, entity, id]).toEqual(['update', 'department', DEPARTMENT_ID])
    expect(changes.before.auditedEntities).toEqual([
      { en: { name: 'Ministries' }, ak: { name: 'Asoɛfie' } },
      { en: { name: 'Agencies' } }
    ])
    expect(changes.after.auditedEntities).toEqual([{ en: { name: 'Agencies' } }])
  })

  it('turns away a list without an English name', async () => {
    await expect(
      call('PUT', {
        ...department,
        auditedEntities: [{ displayOrder: 0, translations: { en: { name: '' } } }]
      })
    ).rejects.toMatchObject({ statusCode: 400 })
    expect(mocks.writes).toEqual([])
  })
})
