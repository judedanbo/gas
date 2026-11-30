import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest'

// The real handler on the real Drizzle query builder; only the MySQL driver is
// replaced. Every statement the handler sends is recorded in `queries` and
// answered from the fixtures below, so the tests can check both what comes back
// and what was asked of the database.
const mocks = vi.hoisted(() => ({
  queries: [] as Array<{ sql: string; params: unknown[] }>,
  respond: (_sql: string, _params: unknown[]): unknown[][] => []
}))

vi.mock('~/server/database', async () => {
  const { drizzle } = await import('drizzle-orm/mysql-proxy')
  const db = drizzle(async (sql, params) => {
    mocks.queries.push({ sql, params })
    return { rows: mocks.respond(sql, params) }
  })
  return {
    getDatabase: () => db,
    getPool: vi.fn(),
    schema: await vi.importActual('~/server/database/schema')
  }
})

// h3 auto-imported helpers — stub BEFORE the dynamic import below.
vi.stubGlobal('defineEventHandler', (h: unknown) => h)
vi.stubGlobal('getQuery', (event: { query: Record<string, unknown> }) => event.query)
vi.stubGlobal('createError', (input: object) => Object.assign(new Error('h3'), input))

interface ListResponse {
  data: Array<{
    id: number
    slug: string
    translations: Record<string, { name: string; description: string | null }>
    functionsCount: number
  }>
  meta: { total: number; page: number; perPage: number; lastPage: number }
}

type Handler = (event: {
  method: string
  query: Record<string, unknown>
  context: { auth?: { user: { role: string } } }
}) => Promise<ListResponse>

let handler: Handler

beforeAll(async () => {
  handler = (await import('~/server/api/admin/departments/index')).default as unknown as Handler
})

function list(query: Record<string, unknown> = {}, role = 'viewer') {
  return handler({ method: 'GET', query, context: { auth: { user: { role } } } })
}

interface Fixture {
  /** What `count(*)` over the filtered departments returns. */
  total: number
  /** The page of departments: id → English name. */
  departments: Array<{ id: number; name: string }>
  /** Rows of the grouped count: [department_id, count]. */
  functionCounts?: Array<[number, number]>
}

/** Plays MySQL: rows come back as arrays in the order of the selected columns. */
function database({ total, departments, functionCounts = [] }: Fixture) {
  mocks.respond = (sql) => {
    // The first FROM is the table being read; later ones are subqueries.
    const table = /from `(\w+)`/.exec(sql)?.[1]
    if (table === 'departments') {
      if (sql.startsWith('select count(*)')) return [[total]]
      return departments.map(({ id }, index) => [
        id,
        `department-${id}`,
        null,
        index,
        '2026-01-05 09:00:00',
        '2026-01-05 09:00:00',
        null
      ])
    }
    if (table === 'department_translations') {
      return departments.map(({ id, name }) => [id * 10, id, 'en', name, null])
    }
    if (table === 'department_functions') return functionCounts
    throw new Error(`Unexpected query: ${sql}`)
  }
}

function queriesOn(table: string) {
  return mocks.queries.filter(({ sql }) => /from `(\w+)`/.exec(sql)?.[1] === table)
}

/** The statements that decide which departments are listed: the count and the page. */
function listQueries() {
  const [countQuery, pageQuery, ...rest] = queriesOn('departments')
  expect(rest).toEqual([])
  expect(countQuery.sql).toMatch(/^select count\(\*\) from `departments`/)
  // Drizzle leaves the OFFSET out on the first page
  expect(pageQuery.sql).toMatch(/ limit \?( offset \?)?$/)
  return { countQuery, pageQuery }
}

const NAME_SEARCH =
  /`departments`\.`id` in \(select `department_id` from `department_translations` where `department_translations`\.`name` like \?\)/

const THREE_DEPARTMENTS: Fixture = {
  total: 3,
  departments: [
    { id: 1, name: 'Central Government Audit Department' },
    { id: 2, name: 'Commercial Audit Department' },
    { id: 3, name: 'Performance and Special Audit Department' }
  ],
  functionCounts: [
    [1, 4],
    [3, 1]
  ]
}

describe('GET /api/admin/departments', () => {
  beforeEach(() => {
    mocks.queries = []
    database(THREE_DEPARTMENTS)
  })

  describe('functions count', () => {
    it('returns how many functions each department has, 0 when it has none', async () => {
      const { data } = await list()

      expect(data.map((d) => [d.id, d.functionsCount])).toEqual([
        [1, 4],
        [2, 0],
        [3, 1]
      ])
      expect(data[0].translations.en.name).toBe('Central Government Audit Department')
    })

    it('counts the functions of the whole page in one grouped query', async () => {
      await list()

      const functionQueries = queriesOn('department_functions')
      expect(functionQueries).toHaveLength(1)
      expect(functionQueries[0].sql).toBe(
        'select `department_id`, count(*) from `department_functions` ' +
          'where `department_functions`.`department_id` in (?, ?, ?) ' +
          'group by `department_functions`.`department_id`'
      )
      expect(functionQueries[0].params).toEqual([1, 2, 3])
      // count + page + translations + function counts, whatever the page size
      expect(mocks.queries).toHaveLength(4)
    })

    it('skips the translation and function queries when the page is empty', async () => {
      database({ total: 0, departments: [] })

      const res = await list({ search: 'no such department' })

      expect(res).toEqual({ data: [], meta: { total: 0, page: 1, perPage: 20, lastPage: 0 } })
      expect(mocks.queries).toHaveLength(2)
    })
  })

  describe('search', () => {
    it('filters the page and its count by name, in any language', async () => {
      database({
        total: 1,
        departments: [{ id: 2, name: 'Commercial Audit Department' }]
      })

      const res = await list({ search: '  commercial ' })

      const { countQuery, pageQuery } = listQueries()
      for (const query of [countQuery, pageQuery]) {
        expect(query.sql).toMatch(NAME_SEARCH)
        expect(query.sql).not.toContain('`locale`')
        expect(query.params).toContain('%commercial%')
        // deleted departments stay hidden while searching
        expect(query.sql).toContain('`departments`.`deleted_at` is null')
      }
      expect(res.meta).toEqual({ total: 1, page: 1, perPage: 20, lastPage: 1 })
      expect(res.data.map((d) => d.id)).toEqual([2])
    })

    it('pages through the filtered list', async () => {
      database({
        total: 5,
        departments: [{ id: 9, name: 'Internal Audit Unit' }]
      })

      const res = await list({ search: 'audit', page: '3', perPage: '2' })

      const { countQuery, pageQuery } = listQueries()
      expect(countQuery.params).toEqual(['%audit%'])
      expect(pageQuery.params).toEqual(['%audit%', 2, 4])
      expect(res.meta).toEqual({ total: 5, page: 3, perPage: 2, lastPage: 3 })
    })

    it('matches LIKE wildcards in the search term literally', async () => {
      await list({ search: '100%_\\' })

      const { countQuery, pageQuery } = listQueries()
      expect(countQuery.params).toEqual(['%100\\%\\_\\\\%'])
      expect(pageQuery.params[0]).toBe('%100\\%\\_\\\\%')
    })

    it.each([
      ['no search parameter', {}],
      ['an empty search', { search: '' }],
      ['a blank search', { search: '   ' }],
      ['a repeated search parameter', { search: ['audit', 'unit'] }]
    ])('lists every department for %s', async (_label, query) => {
      const res = await list(query)

      const { countQuery, pageQuery } = listQueries()
      for (const { sql } of [countQuery, pageQuery]) {
        expect(sql).not.toMatch(/like/)
        expect(sql).not.toContain('department_translations')
      }
      expect(res.meta.total).toBe(3)
      expect(res.data).toHaveLength(3)
    })

    it('searches deleted departments too when they are included', async () => {
      await list({ search: 'audit', includeDeleted: 'true' })

      const { countQuery, pageQuery } = listQueries()
      for (const query of [countQuery, pageQuery]) {
        expect(query.sql).toMatch(NAME_SEARCH)
        expect(query.sql).not.toContain('deleted_at` is null')
      }
    })
  })

  it('requires an authenticated user', async () => {
    await expect(handler({ method: 'GET', query: {}, context: {} })).rejects.toMatchObject({
      statusCode: 401
    })
    expect(mocks.queries).toEqual([])
  })
})
