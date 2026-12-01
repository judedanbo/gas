/**
 * "Our Offices Nationwide" on /contact: which offices the list shows, and
 * under which heading.
 *
 * Office types (`office_types`, seeded in server/database/seeds/offices.ts)
 * come in two families. Head Office → Regional Office → District Office are
 * places a visitor can go to or call. Sector → Branch → Unit are
 * organisational units — what the management-team admin attaches sector and
 * branch heads to — with no address of their own. Only the first family is an
 * "office near you", and the Head Office already is the page's "Get In Touch"
 * section, so the list is the regional and district offices.
 */

import type { Office } from '~/types'

/** Where offices of a type go on the Contact page. */
export type OfficePlacement =
  /** The "Get In Touch" section at the top; not repeated in the list. */
  | 'get-in-touch'
  /** The region's main card, badged "Regional Office". */
  | 'regional'
  /** Under the region's "District Offices" heading. */
  | 'district'
  /** Not on the page. */
  | 'not-listed'

/**
 * Every office type (`office_types.slug`) and where it goes. A new type needs
 * an entry here — tests/unit/utils/officeDirectory.test.ts compares this with
 * the seed. Until it has one, its offices are not listed: better left out than
 * shown under another type's heading.
 */
export const OFFICE_TYPE_PLACEMENT: Readonly<Record<string, OfficePlacement>> = {
  'head-office': 'get-in-touch',
  'regional-office': 'regional',
  'district-office': 'district',
  sector: 'not-listed',
  branch: 'not-listed',
  unit: 'not-listed'
}

/**
 * Types whose offices can be found somewhere on /contact. Global search links
 * every office result to that page, so it only returns these.
 */
export const CONTACT_PAGE_OFFICE_TYPES: readonly string[] = Object.entries(OFFICE_TYPE_PLACEMENT)
  .filter(([, placement]) => placement !== 'not-listed')
  .map(([slug]) => slug)

/** What the list needs to know about an office to place it. */
export interface DirectoryOffice {
  region: string
  /** The type's display name ("Regional Office"). */
  type?: string
  /** `office_types.slug` ("regional-office"). */
  typeSlug?: string
}

/**
 * An office's type slug. `typeSlug` is what the feed sends; the display name
 * ("Regional Office" → "regional-office") only stands in for it when a copy of
 * the feed cached before the field existed reaches this code.
 */
export function officeTypeSlug(office: Pick<DirectoryOffice, 'type' | 'typeSlug'>): string {
  return office.typeSlug?.trim() || (office.type ?? '').trim().toLowerCase().replace(/\s+/g, '-')
}

const placementBySlug = new Map(Object.entries(OFFICE_TYPE_PLACEMENT))

export function officePlacement(
  office: Pick<DirectoryOffice, 'type' | 'typeSlug'>
): OfficePlacement {
  return placementBySlug.get(officeTypeSlug(office)) ?? 'not-listed'
}

/** One region of the list. */
export interface OfficeRegionGroup<T extends DirectoryOffice = Office> {
  region: string
  /** Normally one; every regional office of the region gets a main card. */
  regionalOffices: T[]
  districtOffices: T[]
  /** The offices listed for the region — one card each. */
  officeCount: number
}

/**
 * The list, region by region in alphabetical order; within a region offices
 * keep the order of the feed (display order). A region with no regional or
 * district office is left out.
 */
export function groupOfficesByRegion<T extends DirectoryOffice>(
  offices: readonly T[] | null | undefined
): OfficeRegionGroup<T>[] {
  const byRegion = new Map<string, OfficeRegionGroup<T>>()

  for (const office of offices ?? []) {
    const placement = officePlacement(office)
    if (placement !== 'regional' && placement !== 'district') continue

    let group = byRegion.get(office.region)
    if (!group) {
      group = { region: office.region, regionalOffices: [], districtOffices: [], officeCount: 0 }
      byRegion.set(office.region, group)
    }
    if (placement === 'regional') group.regionalOffices.push(office)
    else group.districtOffices.push(office)
    group.officeCount++
  }

  return [...byRegion.values()].sort((a, b) => a.region.localeCompare(b.region))
}
