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
    region: string
    phones: string[]
    emails: string[]
    phone: string | null
    email: string | null
    latitude: number | null
    typeName: string
    typeSlug: string
    isSiteContact: boolean
    translations: Record<string, { name: string; address: string | null }>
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
  handler = (await import('~/server/api/admin/offices/index')).default as unknown as Handler
})

function list(query: Record<string, unknown> = {}, role = 'viewer') {
  return handler({ method: 'GET', query, context: { auth: { user: { role } } } })
}

interface OfficeFixture {
  id: number
  name: string
  region: string
  phone: string | null
  /** Every phone number; omit for an office saved before the lists existed. */
  phones?: string[]
}

interface Fixture {
  /** What `count(*)` over the filtered offices returns. */
  total: number
  /** The page of offices the database returns. */
  offices: OfficeFixture[]
  /** The office the public site takes its contact details from, if any. */
  headOfficeId?: number
}

const REGIONAL_OFFICE_TYPE_ID = 2

// Which office is the head office — the one the public site's contact details
// come from — is looked up separately from the list.
const HEAD_OFFICE_LOOKUP = 'from `offices` inner join `office_types`'

/** Plays MySQL: rows come back as arrays in the order of the selected columns. */
function database({ total, offices, headOfficeId }: Fixture) {
  mocks.respond = (sql) => {
    // The first FROM is the table being read; later ones are subqueries.
    const table = /from `(\w+)`/.exec(sql)?.[1]
    if (table === 'offices') {
      if (sql.startsWith('select count(*)')) return [[total]]
      if (sql.includes(HEAD_OFFICE_LOOKUP)) return headOfficeId ? [[headOfficeId]] : []
      return offices.map(({ id, region, phone, phones }, index) => [
        id,
        `office-${id}`,
        REGIONAL_OFFICE_TYPE_ID,
        null,
        region,
        // mysql2 hands JSON columns over already parsed
        phones ?? null,
        phones ? ['info@audit.gov.gh'] : null,
        phone,
        'info@audit.gov.gh',
        null,
        '5.55602000',
        null,
        index,
        '2026-01-05 09:00:00',
        '2026-01-05 09:00:00',
        null
      ])
    }
    if (table === 'office_translations') {
      return offices.map(({ id, name, region }) => [
        id * 10,
        id,
        'en',
        name,
        `${region} Region`,
        null,
        null,
        null
      ])
    }
    if (table === 'office_types') {
      // `?typeSlug=` looks the type up by slug first
      if (sql.startsWith('select `id` from')) return [[REGIONAL_OFFICE_TYPE_ID]]
      return [
        [
          REGIONAL_OFFICE_TYPE_ID,
          'regional-office',
          'Regional Office',
          1,
          '2026-01-05 09:00:00',
          '2026-01-05 09:00:00'
        ]
      ]
    }
    throw new Error(`Unexpected query: ${sql}`)
  }
}

function queriesOn(table: string) {
  return mocks.queries.filter(({ sql }) => /from `(\w+)`/.exec(sql)?.[1] === table)
}

/** The statements that decide which offices are listed: the count and the page. */
function listQueries() {
  const [countQuery, pageQuery, ...rest] = queriesOn('offices').filter(
    ({ sql }) => !sql.includes(HEAD_OFFICE_LOOKUP)
  )
  expect(rest).toEqual([])
  expect(countQuery.sql).toMatch(/^select count\(\*\) from `offices`/)
  // Drizzle leaves the OFFSET out when it is 0
  expect(pageQuery.sql).toMatch(/ order by `offices`\.`display_order` asc limit \?( offset \?)?$/)
  return { countQuery, pageQuery }
}

/** Everything after WHERE, without the page query's ORDER BY and LIMIT. */
function whereOf(sql: string) {
  return sql.split(' where ').slice(1).join(' where ').split(' order by ')[0]
}

// English name or address (subquery on the translations), region, slug, the
// first phone and email, then every phone and email (the JSON lists, as text)
const TEXT_MATCH =
  '`offices`.`id` in (select `office_id` from `office_translations` ' +
  'where (`office_translations`.`locale` = ? ' +
  'and (`office_translations`.`name` like ? or `office_translations`.`address` like ?))) ' +
  'or `offices`.`region` like ? or `offices`.`slug` like ? ' +
  'or `offices`.`phone` like ? or `offices`.`email` like ? ' +
  'or LOWER(CAST(`offices`.`phones` AS CHAR)) LIKE ? ' +
  'or LOWER(CAST(`offices`.`emails` AS CHAR)) LIKE ?'
// … and, for a search that reads as a phone number, the digits alone
const PHONE_DIGITS_MATCH =
  "REGEXP_REPLACE(`offices`.`phone`, '[^0-9]', '') LIKE ? " +
  "or REGEXP_REPLACE(CAST(`offices`.`phones` AS CHAR), '[^0-9,]', '') LIKE ?"
const NOT_DELETED = '`offices`.`deleted_at` is null'

/**
 * The parameters of TEXT_MATCH: the locale, the pattern once per column, and
 * the pattern in lower case for each of the two lists.
 */
function textParams(pattern: string) {
  const lower = pattern.toLowerCase()
  return ['en', pattern, pattern, pattern, pattern, pattern, pattern, lower, lower]
}

const THREE_OFFICES: Fixture = {
  total: 3,
  offices: [
    {
      id: 1,
      name: 'Ahafo Regional Office',
      region: 'Ahafo',
      phone: '0277435555',
      phones: ['0277435555', '0244 998 681']
    },
    // saved before an office could have more than one phone number
    { id: 2, name: 'Bechem District', region: 'Ahafo', phone: '0277 435 555' },
    { id: 3, name: 'Upper West Regional Office', region: 'Upper West', phone: null }
  ],
  headOfficeId: 1
}

describe('GET /api/admin/offices', () => {
  beforeEach(() => {
    mocks.queries = []
    database(THREE_OFFICES)
  })

  it('lists offices with their type, translations and numeric coordinates', async () => {
    const res = await list()

    expect(res.meta).toEqual({ total: 3, page: 1, perPage: 20, lastPage: 1 })
    expect(res.data.map((o) => o.id)).toEqual([1, 2, 3])
    expect(res.data[0]).toMatchObject({
      slug: 'office-1',
      region: 'Ahafo',
      phones: ['0277435555', '0244 998 681'],
      emails: ['info@audit.gov.gh'],
      phone: '0277435555',
      latitude: 5.55602,
      typeName: 'Regional Office',
      typeSlug: 'regional-office',
      translations: { en: { name: 'Ahafo Regional Office', address: 'Ahafo Region' } }
    })
  })

  it('lists the one phone and email of an office that has no lists yet', async () => {
    const res = await list()

    expect(res.data[1]).toMatchObject({ phones: ['0277 435 555'], emails: ['info@audit.gov.gh'] })
    expect(res.data[2]).toMatchObject({ phones: [], emails: ['info@audit.gov.gh'] })
  })

  it('marks the office the public site takes its contact details from', async () => {
    const res = await list()

    expect(res.data.map((o) => o.isSiteContact)).toEqual([true, false, false])
    expect(queriesOn('offices').filter(({ sql }) => sql.includes(HEAD_OFFICE_LOOKUP))).toHaveLength(
      1
    )
  })

  describe('search', () => {
    it('filters the page and its count by English name or address, region, slug, phones and emails', async () => {
      database({
        total: 1,
        offices: [{ id: 3, name: 'Upper West Regional Office', region: 'Upper West', phone: null }]
      })

      const res = await list({ search: '  Upper West ' })

      const { countQuery, pageQuery } = listQueries()
      // deleted offices stay hidden while searching
      const where = `(${NOT_DELETED} and (${TEXT_MATCH}))`
      expect(whereOf(countQuery.sql)).toBe(where)
      expect(whereOf(pageQuery.sql)).toBe(where)
      // the same filter, so the pagination total is the filtered count
      expect(countQuery.params).toEqual(textParams('%Upper West%'))
      expect(pageQuery.params).toEqual([...textParams('%Upper West%'), 20])
      expect(res.meta).toEqual({ total: 1, page: 1, perPage: 20, lastPage: 1 })
      expect(res.data.map((o) => o.id)).toEqual([3])
    })

    it('pages through the filtered list', async () => {
      database({
        total: 5,
        offices: [{ id: 9, name: 'Tumu District', region: 'Upper West', phone: '0244 077 527' }]
      })

      const res = await list({ search: 'district', page: '3', perPage: '2' })

      const { countQuery, pageQuery } = listQueries()
      expect(countQuery.params).toEqual(textParams('%district%'))
      expect(pageQuery.params).toEqual([...textParams('%district%'), 2, 4])
      expect(res.meta).toEqual({ total: 5, page: 3, perPage: 2, lastPage: 3 })
    })

    it('matches LIKE wildcards in the search term literally', async () => {
      await list({ search: '100%_\\' })

      const { countQuery, pageQuery } = listQueries()
      expect(countQuery.params).toEqual(textParams('%100\\%\\_\\\\%'))
      expect(pageQuery.params.slice(0, 9)).toEqual(textParams('%100\\%\\_\\\\%'))
    })

    // The lists are JSON, which compares byte for byte; the other columns
    // ignore case, so the lists are matched in lower case on both sides.
    it('finds a second email address whatever its case', async () => {
      await list({ search: 'PR@Audit.gov.gh' })

      const { countQuery } = listQueries()
      expect(countQuery.params).toEqual([
        'en',
        ...Array(6).fill('%PR@Audit.gov.gh%'),
        '%pr@audit.gov.gh%',
        '%pr@audit.gov.gh%'
      ])
    })

    it.each([
      ['0277435555', '%0277435555%'],
      ['0277 435 555', '%0277435555%'],
      ['+233 (302) 664-929', '%233302664929%'],
      ['0302.664.929', '%0302664929%'],
      ['435', '%435%']
    ])(
      'also compares a phone number search digits to digits: %s',
      async (search, digitsPattern) => {
        await list({ search })

        const { countQuery, pageQuery } = listQueries()
        const where = `(${NOT_DELETED} and (${TEXT_MATCH} or ${PHONE_DIGITS_MATCH}))`
        // the text as typed still goes to every column; the digits only to the
        // first phone and the list of phones
        const params = [...textParams(`%${search}%`), digitsPattern, digitsPattern]
        expect(whereOf(countQuery.sql)).toBe(where)
        expect(whereOf(pageQuery.sql)).toBe(where)
        expect(countQuery.params).toEqual(params)
        expect(pageQuery.params).toEqual([...params, 20])
      }
    )

    it.each([['Tamale 2'], ['district-a'], ['info@audit.gov.gh'], ['GA-110-8787'], ['+'], ['( )']])(
      'does not compare digits for a search that is not a phone number: %s',
      async (search) => {
        await list({ search })

        const { countQuery, pageQuery } = listQueries()
        for (const query of [countQuery, pageQuery]) {
          expect(whereOf(query.sql)).toBe(`(${NOT_DELETED} and (${TEXT_MATCH}))`)
        }
        expect(countQuery.params).toEqual(textParams(`%${search}%`))
      }
    )

    it.each([
      ['no search parameter', {}],
      ['an empty search', { search: '' }],
      ['a blank search', { search: '   ' }],
      ['a repeated search parameter', { search: ['ahafo', 'bono'] }]
    ])('lists every office for %s', async (_label, query) => {
      const res = await list(query)

      const { countQuery, pageQuery } = listQueries()
      for (const { sql, params } of [countQuery, pageQuery]) {
        expect(whereOf(sql)).toBe(NOT_DELETED)
        expect(params).not.toContain('en')
      }
      expect(res.meta.total).toBe(3)
      expect(res.data).toHaveLength(3)
    })

    it('searches deleted offices too when they are included', async () => {
      await list({ search: 'ahafo', includeDeleted: 'true' })

      const { countQuery, pageQuery } = listQueries()
      for (const query of [countQuery, pageQuery]) {
        expect(whereOf(query.sql)).toBe(`(${TEXT_MATCH})`)
      }
    })

    it('returns an empty page and a zero total when nothing matches', async () => {
      database({ total: 0, offices: [] })

      const res = await list({ search: 'no such office' })

      expect(res).toEqual({ data: [], meta: { total: 0, page: 1, perPage: 20, lastPage: 0 } })
      // count + page only: nothing to load translations, types or the head office for
      expect(mocks.queries).toHaveLength(2)
    })
  })

  // Other admin pages fill their select boxes with ?typeSlug= / ?parentId=:
  // everything that matches, in one unpaginated response.
  describe('dropdown mode', () => {
    it('returns every office of a type, ignoring page and perPage', async () => {
      const res = await list({ typeSlug: 'regional-office', page: '2', perPage: '1' })

      const { countQuery, pageQuery } = listQueries()
      const where = `(${NOT_DELETED} and \`offices\`.\`type_id\` = ?)`
      expect(whereOf(countQuery.sql)).toBe(where)
      expect(whereOf(pageQuery.sql)).toBe(where)
      expect(pageQuery.sql).not.toContain('offset')
      expect(pageQuery.params).toEqual([REGIONAL_OFFICE_TYPE_ID, 1000])
      expect(res.data).toHaveLength(3)
      expect(res.meta).toEqual({ total: 3, page: 1, perPage: 3, lastPage: 1 })
    })

    it('returns every child of a parent office', async () => {
      const res = await list({ parentId: '7' })

      const { countQuery, pageQuery } = listQueries()
      const where = `(${NOT_DELETED} and \`offices\`.\`parent_id\` = ?)`
      expect(whereOf(countQuery.sql)).toBe(where)
      expect(whereOf(pageQuery.sql)).toBe(where)
      expect(pageQuery.params).toEqual([7, 1000])
      expect(res.meta).toEqual({ total: 3, page: 1, perPage: 3, lastPage: 1 })
    })

    it('narrows the options when a search comes with it, still unpaginated', async () => {
      database({
        total: 1,
        offices: [{ id: 1, name: 'Ahafo Regional Office', region: 'Ahafo', phone: '0277435555' }]
      })

      const res = await list({ typeSlug: 'regional-office', search: 'ahafo' })

      const { pageQuery } = listQueries()
      expect(whereOf(pageQuery.sql)).toBe(
        `(${NOT_DELETED} and \`offices\`.\`type_id\` = ? and (${TEXT_MATCH}))`
      )
      expect(pageQuery.params).toEqual([REGIONAL_OFFICE_TYPE_ID, ...textParams('%ahafo%'), 1000])
      expect(res.meta).toEqual({ total: 1, page: 1, perPage: 1, lastPage: 1 })
    })
  })

  it('requires an authenticated user', async () => {
    await expect(handler({ method: 'GET', query: {}, context: {} })).rejects.toMatchObject({
      statusCode: 401
    })
    expect(mocks.queries).toEqual([])
  })
})
