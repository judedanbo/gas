/**
 * Site statistics — every figure in a public stat display, edited at
 * /admin/site-stats. Shared by the server (API, validation, seed, migration)
 * and the client (admin pages, the fallback in useSiteStats).
 *
 * A section is one display. The set of figures is fixed: they are edited, never
 * created or deleted, so a new figure means a new entry in DEFAULT_SITE_STATS
 * and a migration that inserts it.
 */

/** Order is the order of the groups on /admin/site-stats. */
export const SITE_STAT_SECTIONS = [
  'home',
  'about_service',
  'about_legacy',
  'about_departments',
  'about_workforce',
  'about_regional'
] as const
export type SiteStatSection = (typeof SITE_STAT_SECTIONS)[number]

/**
 * Where a figure's value comes from:
 *  - manual: the number entered in the admin form
 *  - hr_api: the HR application's API, with the manual value as override/stand-in
 *  - linked: whatever another figure shows, so a number that appears in several
 *            displays (staff, districts, years of service) is set once
 */
export const SITE_STAT_SOURCES = ['manual', 'hr_api', 'linked'] as const
export type SiteStatSource = (typeof SITE_STAT_SOURCES)[number]

export const SITE_STAT_SECTION_META: Record<
  SiteStatSection,
  { title: string; description: string }
> = {
  home: {
    title: 'Home Page and About Us',
    description:
      'The counters below the slideshow on the home page. The same four figures appear under "Who We Are" on /about.'
  },
  about_service: {
    title: 'About — The Service',
    description: 'The "Our Audit Universe" figures on /about/the-service.'
  },
  about_legacy: {
    title: 'About — Past Auditors-General',
    description: 'The "A Legacy of Excellence" figures on /about/past-auditors-general.'
  },
  about_departments: {
    title: 'About — Departmental Profile: Organizational Structure',
    description:
      'Shown between two figures the page counts for itself: the departments published at /admin/departments and the operational support units it lists.'
  },
  about_workforce: {
    title: 'About — Departmental Profile: Our Workforce',
    description: 'The "Our Workforce" figures at the foot of /about/departmental-profile.'
  },
  about_regional: {
    title: 'About — Management Team: Regional Presence',
    description: 'The "Regional Presence" figures on /about/management-team.'
  }
}

/** The figure whose value is also used in the text of /about ("For over 115 years"). */
export const YEARS_OF_SERVICE_STAT_KEY = 'home_years_of_service'

/** The fields that decide what a figure displays. */
export interface StatValueFields {
  statKey: string
  source: SiteStatSource
  manualValue: number
  apiValue: number | null
  overrideEnabled: boolean
  linkedStatKey: string | null
}

/** The value of a figure taken on its own: the HR value when it applies, else the manual one. */
function ownValue(stat: Omit<StatValueFields, 'statKey' | 'linkedStatKey'>): number {
  const useApi = stat.source === 'hr_api' && !stat.overrideEnabled && stat.apiValue != null
  return useApi ? (stat.apiValue as number) : stat.manualValue
}

/** Index figures by key, for resolving linked ones. */
export function statsByKey<T extends { statKey: string }>(stats: readonly T[]): Map<string, T> {
  return new Map(stats.map((stat) => [stat.statKey, stat]))
}

/**
 * The value a figure displays — the one rule behind the public API and the
 * admin pages.
 *
 * A linked figure shows the value of the figure it follows. Links are one step
 * only (the admin API refuses a chain), so if the followed figure is missing,
 * is the figure itself, or is linked too, the figure falls back to its own
 * manual value rather than showing nothing.
 */
export function resolveStatValue(
  stat: StatValueFields,
  byKey?: ReadonlyMap<string, StatValueFields>
): number {
  if (stat.source === 'linked') {
    const target = stat.linkedStatKey ? byKey?.get(stat.linkedStatKey) : undefined
    if (target && target.statKey !== stat.statKey && target.source !== 'linked') {
      return ownValue(target)
    }
    return stat.manualValue
  }
  return ownValue(stat)
}

/**
 * Why `stat` cannot follow `targetKey`, or null if it can. Shared by the admin
 * form (to explain before saving) and the admin API (to enforce).
 */
export function linkProblem(
  stat: { statKey: string },
  targetKey: string | null | undefined,
  all: ReadonlyArray<{ statKey: string; source: SiteStatSource; linkedStatKey: string | null }>
): string | null {
  if (!targetKey) return 'Choose the figure to follow.'
  if (targetKey === stat.statKey) return 'A figure cannot follow itself.'
  const target = all.find((s) => s.statKey === targetKey)
  if (!target) return 'That figure does not exist.'
  if (target.source === 'linked') {
    return 'That figure follows another one. Choose the figure it follows instead.'
  }
  const follower = all.find((s) => s.source === 'linked' && s.linkedStatKey === stat.statKey)
  if (follower) {
    return 'Other figures follow this one, so it needs a value of its own.'
  }
  return null
}

/** A figure as the site ships it, before any admin edit. */
export interface DefaultSiteStat {
  section: SiteStatSection
  statKey: string
  label: string
  /** Appended to the number, e.g. '+'. */
  suffix: string
  /** Heroicon name; null for a display without icons. */
  icon: string | null
  displayOrder: number
  source: SiteStatSource
  hrMetricKey?: string
  linkedStatKey?: string
  /** The manual value. For a linked or HR figure, what shows until the other value is there. */
  value: number
}

/**
 * The fixed set of figures and their starting values — the numbers that were
 * once hard-coded in the pages. Migration 0018 inserts any that are missing
 * (tests/unit/utils/siteStats.test.ts keeps the two in step), the seed script
 * does the same, and useSiteStats falls back to them if the API cannot be
 * reached. After that they are edited at /admin/site-stats, not here.
 *
 * Migration 0019 is such an edit: it moves the staff figures that still read
 * as inserted to those of the Strategic Plan 2026-2030 (2,278 staff, 1,729
 * operational, 550 qualified accountants). The values below stay what 0018
 * inserts, and what 0019 looks for.
 */
export const DEFAULT_SITE_STATS: readonly DefaultSiteStat[] = [
  // Home page counters, also "Who We Are" on /about (no icons)
  {
    section: 'home',
    statKey: YEARS_OF_SERVICE_STAT_KEY,
    label: 'Years of Service',
    suffix: '+',
    icon: null,
    displayOrder: 0,
    source: 'manual',
    value: 115
  },
  {
    section: 'home',
    statKey: 'home_staff_members',
    label: 'Staff Members',
    suffix: '',
    icon: null,
    displayOrder: 1,
    // Pulled from the HR application once configured; override to force a manual value.
    source: 'hr_api',
    hrMetricKey: 'staff_total',
    value: 2295
  },
  {
    section: 'home',
    statKey: 'home_regions_covered',
    label: 'Regions Covered',
    suffix: '',
    icon: null,
    displayOrder: 2,
    source: 'manual',
    value: 16
  },
  {
    section: 'home',
    statKey: 'home_districts_nationwide',
    label: 'Districts Nationwide',
    suffix: '',
    icon: null,
    displayOrder: 3,
    source: 'manual',
    value: 95
  },

  // /about/the-service — Our Audit Universe
  {
    section: 'about_service',
    statKey: 'service_ministries',
    label: 'Ministries',
    suffix: '+',
    icon: 'heroicons:building-library',
    displayOrder: 0,
    source: 'manual',
    value: 35
  },
  {
    section: 'about_service',
    statKey: 'service_departments_agencies',
    label: 'Departments & Agencies',
    suffix: '+',
    icon: 'heroicons:building-office',
    displayOrder: 1,
    source: 'manual',
    value: 200
  },
  {
    section: 'about_service',
    statKey: 'service_mmdas',
    label: 'MMDAs',
    suffix: '',
    icon: 'heroicons:building-office',
    displayOrder: 2,
    source: 'manual',
    value: 261
  },
  {
    section: 'about_service',
    statKey: 'service_public_institutions',
    label: 'Public Institutions',
    suffix: '+',
    icon: 'heroicons:building-library',
    displayOrder: 3,
    source: 'manual',
    value: 100
  },

  // /about/past-auditors-general — A Legacy of Excellence
  {
    section: 'about_legacy',
    statKey: 'legacy_years_of_service',
    label: 'Years of Service',
    suffix: '+',
    icon: 'heroicons:document',
    displayOrder: 0,
    source: 'linked',
    linkedStatKey: YEARS_OF_SERVICE_STAT_KEY,
    value: 115
  },
  {
    section: 'about_legacy',
    statKey: 'legacy_auditors_general',
    label: 'Auditors-General',
    suffix: '',
    icon: 'heroicons:user',
    displayOrder: 1,
    source: 'manual',
    value: 13
  },
  {
    section: 'about_legacy',
    statKey: 'legacy_republics_served',
    label: 'Republics Served',
    suffix: '',
    icon: 'heroicons:flag',
    displayOrder: 2,
    source: 'manual',
    value: 4
  },

  // /about/departmental-profile — Our Organizational Structure
  {
    section: 'about_departments',
    statKey: 'departments_deputy_auditors_general',
    label: 'Deputy Auditors-General',
    suffix: '',
    icon: 'heroicons:user-group',
    displayOrder: 0,
    source: 'manual',
    value: 6
  },

  // /about/departmental-profile — Our Workforce (no icons)
  {
    section: 'about_workforce',
    statKey: 'workforce_total_staff',
    label: 'Total Staff',
    suffix: '',
    icon: null,
    displayOrder: 0,
    source: 'linked',
    linkedStatKey: 'home_staff_members',
    value: 2295
  },
  {
    section: 'about_workforce',
    statKey: 'workforce_audit_staff',
    label: 'Audit Staff',
    suffix: '+',
    icon: null,
    displayOrder: 1,
    source: 'manual',
    value: 1800
  },
  {
    section: 'about_workforce',
    statKey: 'workforce_professional_accountants',
    label: 'Professional Accountants',
    suffix: '+',
    icon: null,
    displayOrder: 2,
    source: 'manual',
    value: 400
  },
  {
    section: 'about_workforce',
    statKey: 'workforce_district_presence',
    label: 'District Presence',
    suffix: '',
    icon: null,
    displayOrder: 3,
    source: 'linked',
    linkedStatKey: 'home_districts_nationwide',
    value: 95
  },

  // /about/management-team — Regional Presence
  {
    section: 'about_regional',
    statKey: 'regional_headquarters',
    label: 'Headquarters (Accra)',
    suffix: '',
    icon: 'heroicons:building-library',
    displayOrder: 0,
    source: 'manual',
    value: 1
  },
  {
    section: 'about_regional',
    statKey: 'regional_accra_branches',
    label: 'Accra Branches',
    suffix: '',
    icon: 'heroicons:building-office',
    displayOrder: 1,
    source: 'manual',
    value: 17
  },
  {
    section: 'about_regional',
    statKey: 'regional_regional_offices',
    label: 'Regional Offices',
    suffix: '',
    icon: 'heroicons:map-pin',
    displayOrder: 2,
    source: 'linked',
    linkedStatKey: 'home_regions_covered',
    value: 16
  },
  {
    section: 'about_regional',
    statKey: 'regional_district_offices',
    label: 'District Offices',
    suffix: '',
    icon: 'heroicons:map-pin',
    displayOrder: 3,
    source: 'linked',
    linkedStatKey: 'home_districts_nationwide',
    value: 95
  }
]
