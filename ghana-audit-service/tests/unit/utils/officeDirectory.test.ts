import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  CONTACT_PAGE_OFFICE_TYPES,
  OFFICE_TYPE_PLACEMENT,
  groupOfficesByRegion,
  officePlacement,
  officeTypeSlug
} from '~/utils/officeDirectory'

/** As much of an office as the grouping reads, plus a name to tell them apart. */
interface TestOffice {
  id: string
  name: string
  type: string
  typeSlug?: string
  region: string
}

const TYPE_NAMES: Record<string, string> = {
  'head-office': 'Head Office',
  'regional-office': 'Regional Office',
  'district-office': 'District Office',
  sector: 'Sector',
  branch: 'Branch',
  unit: 'Unit'
}

let nextId = 1
function office(typeSlug: string, name: string, region = 'Greater Accra'): TestOffice {
  return { id: String(nextId++), name, type: TYPE_NAMES[typeSlug] ?? typeSlug, typeSlug, region }
}

/** Greater Accra as seeded: the head office, a regional office, districts and the six sectors. */
function greaterAccra(): TestOffice[] {
  return [
    office('head-office', 'Head Office'),
    office('regional-office', 'Greater Accra Regional Office'),
    office('sector', 'Sector 1'),
    office('district-office', 'Tema District'),
    office('sector', 'Sector 2'),
    office('district-office', 'Dodowa District'),
    office('sector', 'Sector 3'),
    office('district-office', 'AMA District')
  ]
}

const names = (offices: TestOffice[]) => offices.map((o) => o.name)

describe('OFFICE_TYPE_PLACEMENT', () => {
  it('places every office type the seed creates', () => {
    const seed = readFileSync(
      resolve(__dirname, '../../../server/database/seeds/offices.ts'),
      'utf8'
    )
    const seeded = [...seed.matchAll(/\{ slug: '([a-z-]+)', name: '[^']+', displayOrder: \d+ \}/g)]
      .map((m) => m[1])
      .sort()

    expect(seeded).toHaveLength(6)
    expect(Object.keys(OFFICE_TYPE_PLACEMENT).sort()).toEqual(seeded)
  })

  it('keeps organisational units off the Contact page', () => {
    expect(OFFICE_TYPE_PLACEMENT.sector).toBe('not-listed')
    expect(OFFICE_TYPE_PLACEMENT.branch).toBe('not-listed')
    expect(OFFICE_TYPE_PLACEMENT.unit).toBe('not-listed')
    expect([...CONTACT_PAGE_OFFICE_TYPES].sort()).toEqual([
      'district-office',
      'head-office',
      'regional-office'
    ])
  })
})

describe('officeTypeSlug / officePlacement', () => {
  it('uses the slug the feed sends', () => {
    expect(officeTypeSlug({ type: 'Regional Office', typeSlug: 'regional-office' })).toBe(
      'regional-office'
    )
    expect(officePlacement({ type: 'Regional Office', typeSlug: 'regional-office' })).toBe(
      'regional'
    )
  })

  it('goes by the slug, not the name, when the two disagree', () => {
    // A type renamed in the database keeps its slug.
    expect(officePlacement({ type: 'Area Office', typeSlug: 'district-office' })).toBe('district')
    expect(officePlacement({ type: 'Regional Office', typeSlug: 'sector' })).toBe('not-listed')
  })

  it('falls back to the name for a feed cached before typeSlug existed', () => {
    expect(officePlacement({ type: 'Head Office' })).toBe('get-in-touch')
    expect(officePlacement({ type: 'Regional Office' })).toBe('regional')
    expect(officePlacement({ type: 'District Office', typeSlug: '' })).toBe('district')
    expect(officePlacement({ type: ' Sector ' })).toBe('not-listed')
  })

  it('does not list a type it has no placement for', () => {
    expect(officePlacement({ type: 'Liaison Office', typeSlug: 'liaison-office' })).toBe(
      'not-listed'
    )
    expect(officePlacement({ type: '', typeSlug: '' })).toBe('not-listed')
    expect(officePlacement({})).toBe('not-listed')
    // Names of Object.prototype members are not office types.
    expect(officePlacement({ typeSlug: 'constructor' })).toBe('not-listed')
    expect(officePlacement({ typeSlug: 'toString' })).toBe('not-listed')
  })
})

describe('groupOfficesByRegion', () => {
  it('lists the regional office and the district offices of a region, and nothing else', () => {
    const [group, ...rest] = groupOfficesByRegion(greaterAccra())

    expect(rest).toEqual([])
    expect(group.region).toBe('Greater Accra')
    expect(names(group.regionalOffices)).toEqual(['Greater Accra Regional Office'])
    expect(names(group.districtOffices)).toEqual([
      'Tema District',
      'Dodowa District',
      'AMA District'
    ])
  })

  it('puts only District Office–type offices under "District Offices"', () => {
    const groups = groupOfficesByRegion([
      ...greaterAccra(),
      office('branch', 'Branch A'),
      office('unit', 'Unit 1'),
      office('liaison-office', 'Liaison Office')
    ])

    for (const group of groups) {
      expect(group.districtOffices.map((o) => o.typeSlug)).toEqual(
        group.districtOffices.map(() => 'district-office')
      )
      expect(group.regionalOffices.map((o) => o.typeSlug)).toEqual(
        group.regionalOffices.map(() => 'regional-office')
      )
    }
  })

  it('leaves the Head Office out: it is the "Get In Touch" section', () => {
    const listed = groupOfficesByRegion(greaterAccra()).flatMap((g) => [
      ...g.regionalOffices,
      ...g.districtOffices
    ])

    expect(listed.some((o) => o.typeSlug === 'head-office')).toBe(false)
    expect(names(listed)).not.toContain('Head Office')
  })

  it('counts exactly the offices it lists', () => {
    const groups = groupOfficesByRegion([
      ...greaterAccra(),
      office('regional-office', 'Ahafo Regional Office', 'Ahafo'),
      office('district-office', 'Bechem District', 'Ahafo'),
      office('district-office', 'Gambaga District', 'North East')
    ])

    expect(groups.map((g) => [g.region, g.officeCount])).toEqual([
      ['Ahafo', 2],
      ['Greater Accra', 4],
      ['North East', 1]
    ])
    for (const group of groups) {
      expect(group.officeCount).toBe(group.regionalOffices.length + group.districtOffices.length)
    }
  })

  it('shows every regional office when a region has more than one', () => {
    const [group] = groupOfficesByRegion([
      office('regional-office', 'Ashanti Regional Office', 'Ashanti'),
      office('regional-office', 'Ashanti Regional Office (Annex)', 'Ashanti'),
      office('district-office', 'Obuasi District', 'Ashanti')
    ])

    expect(names(group.regionalOffices)).toEqual([
      'Ashanti Regional Office',
      'Ashanti Regional Office (Annex)'
    ])
    expect(group.officeCount).toBe(3)
  })

  it('lists the district offices of a region that has no regional office', () => {
    const [group] = groupOfficesByRegion([
      office('district-office', 'Gambaga District', 'North East')
    ])

    expect(group.regionalOffices).toEqual([])
    expect(names(group.districtOffices)).toEqual(['Gambaga District'])
    expect(group.officeCount).toBe(1)
  })

  it('leaves out a region with nothing to list', () => {
    const groups = groupOfficesByRegion([
      office('head-office', 'Head Office', 'Greater Accra'),
      office('sector', 'Sector 1', 'Greater Accra'),
      office('regional-office', 'Volta Regional Office', 'Volta')
    ])

    expect(groups.map((g) => g.region)).toEqual(['Volta'])
  })

  it('sorts regions alphabetically and keeps the feed order within a region', () => {
    const groups = groupOfficesByRegion([
      office('district-office', 'Keta District', 'Volta'),
      office('district-office', 'Goaso District', 'Ahafo'),
      office('district-office', 'Hohoe District', 'Volta'),
      office('regional-office', 'Bono Regional Office', 'Bono'),
      office('district-office', 'Bechem District', 'Ahafo')
    ])

    expect(groups.map((g) => g.region)).toEqual(['Ahafo', 'Bono', 'Volta'])
    expect(names(groups[0].districtOffices)).toEqual(['Goaso District', 'Bechem District'])
    expect(names(groups[2].districtOffices)).toEqual(['Keta District', 'Hohoe District'])
  })

  it('groups a feed that has no typeSlug by the type name', () => {
    const cached: TestOffice[] = greaterAccra().map(({ typeSlug: _typeSlug, ...rest }) => rest)
    const [group] = groupOfficesByRegion(cached)

    expect(names(group.regionalOffices)).toEqual(['Greater Accra Regional Office'])
    expect(names(group.districtOffices)).toEqual([
      'Tema District',
      'Dodowa District',
      'AMA District'
    ])
    expect(group.officeCount).toBe(4)
  })

  it('returns nothing for a feed that has not loaded', () => {
    expect(groupOfficesByRegion(null)).toEqual([])
    expect(groupOfficesByRegion(undefined)).toEqual([])
    expect(groupOfficesByRegion([])).toEqual([])
  })
})
