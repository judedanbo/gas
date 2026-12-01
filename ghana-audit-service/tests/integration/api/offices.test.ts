import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { H3Event, EventHandlerRequest } from 'h3'
import type { Office } from '~/types'

/**
 * GET /api/offices — the feed behind "Our Offices Nationwide" on /contact.
 * The page tells office types apart by `typeSlug`, so every office must carry
 * the slug of its own type.
 */

const tableResults = new Map<string, unknown[]>()

vi.mock('../../../server/database', () => {
  // Any column access returns a sentinel, so the handler can build its
  // conditions; rows come back by the table a query selects from.
  const table = (name: string) =>
    new Proxy(
      { __tag: name },
      {
        get(target, prop) {
          if (prop === '__tag') return target.__tag
          if (typeof prop === 'symbol') return undefined
          return { __column: `${name}.${String(prop)}` }
        }
      }
    )

  function makeBuilder() {
    let from = ''
    const builder: Record<string, unknown> = {
      from(source: { __tag: string }) {
        from = source.__tag
        return builder
      },
      where: () => builder,
      orderBy: () => builder,
      then(resolve: (value: unknown) => void) {
        resolve(tableResults.get(from) ?? [])
      }
    }
    return builder
  }

  return {
    schema: {
      offices: table('offices'),
      officeTranslations: table('officeTranslations'),
      officeTypes: table('officeTypes')
    },
    getDatabase: () => ({ select: () => makeBuilder() })
  }
})

const mockGetQuery = vi.fn()
vi.stubGlobal('getQuery', mockGetQuery)
vi.stubGlobal(
  'getHeader',
  vi.fn(() => '')
)
vi.stubGlobal('defineEventHandler', <T>(handler: T) => handler)

const createMockEvent = () =>
  ({ node: { req: {}, res: {} } }) as unknown as H3Event<EventHandlerRequest>

async function importHandler() {
  vi.resetModules()
  const mod = await import('../../../server/api/offices')
  return mod.default as (event: H3Event<EventHandlerRequest>) => Promise<Office[]>
}

const TYPES = [
  { id: 1, slug: 'head-office', name: 'Head Office' },
  { id: 2, slug: 'regional-office', name: 'Regional Office' },
  { id: 3, slug: 'district-office', name: 'District Office' },
  { id: 4, slug: 'sector', name: 'Sector' }
]

function officeRow(id: number, typeId: number, region = 'Greater Accra') {
  return {
    id,
    slug: `office-${id}`,
    typeId,
    parentId: null,
    region,
    phone: null,
    email: null,
    latitude: null,
    longitude: null,
    displayOrder: id,
    createdAt: new Date(0),
    updatedAt: new Date(0),
    deletedAt: null
  }
}

function seedOffices(rows: ReturnType<typeof officeRow>[]) {
  tableResults.set('offices', rows)
  tableResults.set(
    'officeTranslations',
    rows.map((row) => ({
      id: row.id,
      officeId: row.id,
      locale: 'en',
      name: `Office ${row.id}`,
      address: `${row.region} Region`
    }))
  )
  tableResults.set('officeTypes', TYPES)
}

describe('GET /api/offices', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    tableResults.clear()
    mockGetQuery.mockReturnValue({})
  })

  it('sends each office with the slug and the name of its type', async () => {
    seedOffices([
      officeRow(10, 1),
      officeRow(11, 2),
      officeRow(12, 3),
      officeRow(13, 4),
      officeRow(14, 3, 'Ahafo')
    ])
    const handler = await importHandler()

    const offices = await handler(createMockEvent())

    expect(offices.map((o) => [o.id, o.typeSlug, o.type])).toEqual([
      ['10', 'head-office', 'Head Office'],
      ['11', 'regional-office', 'Regional Office'],
      ['12', 'district-office', 'District Office'],
      ['13', 'sector', 'Sector'],
      ['14', 'district-office', 'District Office']
    ])
  })

  it('sends an empty slug, not a guess, for an office whose type is missing', async () => {
    seedOffices([officeRow(20, 99)])
    const handler = await importHandler()

    const [office] = await handler(createMockEvent())

    expect(office.typeSlug).toBe('')
    expect(office.type).toBe('')
  })

  it('returns no offices when there are none', async () => {
    const handler = await importHandler()

    expect(await handler(createMockEvent())).toEqual([])
  })
})
