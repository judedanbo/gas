import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { describe, it, expect, beforeAll, vi } from 'vitest'
import type { NuxtConfig } from 'nuxt/schema'
import { PAGE_CACHE_NAME } from '~/server/utils/pageCache'
import {
  DEFAULT_SITE_STATS,
  SITE_STAT_SECTIONS,
  SITE_STAT_SECTION_META,
  SITE_STAT_SOURCES,
  YEARS_OF_SERVICE_STAT_KEY,
  linkProblem,
  resolveStatValue,
  statsByKey,
  type StatValueFields
} from '~/utils/siteStats'
import { siteStats } from '~/server/database/schema/site-stats'
import { insertMissingSiteStatsSql } from '~/server/database/seeds/data/site-stats'

function stat(overrides: Partial<StatValueFields> = {}): StatValueFields {
  return {
    statKey: 'a',
    source: 'manual',
    manualValue: 42,
    apiValue: null,
    overrideEnabled: false,
    linkedStatKey: null,
    ...overrides
  }
}

describe('resolveStatValue', () => {
  it('uses manualValue for manual-source stats', () => {
    expect(resolveStatValue(stat({ apiValue: 9999 }))).toBe(42)
  })

  it('uses apiValue for hr_api stats when populated and not overridden', () => {
    expect(resolveStatValue(stat({ source: 'hr_api', apiValue: 2310, manualValue: 2295 }))).toBe(
      2310
    )
  })

  it('uses manualValue for hr_api stats when the override is enabled', () => {
    expect(
      resolveStatValue(
        stat({ source: 'hr_api', overrideEnabled: true, apiValue: 2310, manualValue: 2295 })
      )
    ).toBe(2295)
  })

  it('falls back to manualValue for hr_api stats when apiValue is null', () => {
    expect(resolveStatValue(stat({ source: 'hr_api', manualValue: 2295 }))).toBe(2295)
  })

  describe('linked stats', () => {
    const follower = stat({
      statKey: 'total_staff',
      source: 'linked',
      linkedStatKey: 'staff',
      manualValue: 1
    })

    it('show the manual value of the figure they follow', () => {
      const byKey = statsByKey([follower, stat({ statKey: 'staff', manualValue: 2400 })])
      expect(resolveStatValue(follower, byKey)).toBe(2400)
    })

    it('show the HR value when the figure they follow is HR-backed', () => {
      const staff = stat({ statKey: 'staff', source: 'hr_api', apiValue: 2310, manualValue: 2295 })
      expect(resolveStatValue(follower, statsByKey([follower, staff]))).toBe(2310)
      expect(
        resolveStatValue(follower, statsByKey([follower, { ...staff, overrideEnabled: true }]))
      ).toBe(2295)
    })

    it('fall back to their own value when the figure they follow is missing', () => {
      expect(resolveStatValue(follower, statsByKey([follower]))).toBe(1)
      expect(resolveStatValue(follower)).toBe(1)
      expect(resolveStatValue({ ...follower, linkedStatKey: null }, statsByKey([follower]))).toBe(1)
    })

    it('never follow a chain or themselves', () => {
      const chained = stat({
        statKey: 'staff',
        source: 'linked',
        linkedStatKey: 'other',
        manualValue: 7
      })
      const other = stat({ statKey: 'other', manualValue: 99 })
      expect(resolveStatValue(follower, statsByKey([follower, chained, other]))).toBe(1)

      const self = { ...follower, linkedStatKey: 'total_staff' }
      expect(resolveStatValue(self, statsByKey([self]))).toBe(1)
    })
  })
})

describe('linkProblem', () => {
  const all = [
    { statKey: 'staff', source: 'hr_api' as const, linkedStatKey: null },
    { statKey: 'total_staff', source: 'linked' as const, linkedStatKey: 'staff' },
    { statKey: 'districts', source: 'manual' as const, linkedStatKey: null }
  ]

  it('accepts a figure that has a value of its own', () => {
    expect(linkProblem({ statKey: 'districts' }, 'staff', all)).toBeNull()
    expect(linkProblem({ statKey: 'total_staff' }, 'districts', all)).toBeNull()
  })

  it('needs a figure to follow', () => {
    expect(linkProblem({ statKey: 'districts' }, null, all)).toMatch(/choose/i)
    expect(linkProblem({ statKey: 'districts' }, '', all)).toMatch(/choose/i)
  })

  it('refuses the figure itself, an unknown figure and a linked figure', () => {
    expect(linkProblem({ statKey: 'districts' }, 'districts', all)).toMatch(/itself/)
    expect(linkProblem({ statKey: 'districts' }, 'nope', all)).toMatch(/does not exist/)
    expect(linkProblem({ statKey: 'districts' }, 'total_staff', all)).toMatch(/follows another/)
  })

  it('refuses to link a figure that others follow', () => {
    expect(linkProblem({ statKey: 'staff' }, 'districts', all)).toMatch(/follow this one/)
  })
})

describe('the fixed set of figures', () => {
  it('has a title and description for every section', () => {
    for (const section of SITE_STAT_SECTIONS) {
      expect(SITE_STAT_SECTION_META[section].title).toBeTruthy()
      expect(SITE_STAT_SECTION_META[section].description).toBeTruthy()
    }
  })

  it('matches the enums of the site_stats table', () => {
    expect(siteStats.section.enumValues).toEqual([...SITE_STAT_SECTIONS])
    expect(siteStats.source.enumValues).toEqual([...SITE_STAT_SOURCES])
  })

  it('gives every section at least one figure, each under its own key', () => {
    const keys = DEFAULT_SITE_STATS.map((s) => s.statKey)
    expect(new Set(keys).size).toBe(keys.length)
    for (const section of SITE_STAT_SECTIONS) {
      expect(DEFAULT_SITE_STATS.some((s) => s.section === section)).toBe(true)
    }
    expect(keys).toContain(YEARS_OF_SERVICE_STAT_KEY)
  })

  it('only links figures in ways the admin API would accept', () => {
    const all = DEFAULT_SITE_STATS.map((s) => ({
      statKey: s.statKey,
      source: s.source,
      linkedStatKey: s.linkedStatKey ?? null
    }))
    for (const s of DEFAULT_SITE_STATS) {
      if (s.source === 'linked') {
        expect(linkProblem(s, s.linkedStatKey, all), s.statKey).toBeNull()
      } else {
        expect(s.linkedStatKey, s.statKey).toBeUndefined()
      }
    }
  })

  it('starts a linked figure on the same number as the one it follows', () => {
    const byKey = new Map(DEFAULT_SITE_STATS.map((s) => [s.statKey, s]))
    for (const s of DEFAULT_SITE_STATS) {
      if (s.linkedStatKey) expect(s.value, s.statKey).toBe(byKey.get(s.linkedStatKey)?.value)
    }
  })

  it('shows one number for a figure that appears in several displays', () => {
    const follows = (key: string) =>
      DEFAULT_SITE_STATS.find((s) => s.statKey === key)?.linkedStatKey
    expect(follows('legacy_years_of_service')).toBe('home_years_of_service')
    expect(follows('workforce_total_staff')).toBe('home_staff_members')
    expect(follows('workforce_district_presence')).toBe('home_districts_nationwide')
    expect(follows('regional_district_offices')).toBe('home_districts_nationwide')
    expect(follows('regional_regional_offices')).toBe('home_regions_covered')
  })

  it('is what migration 0018 inserts', () => {
    const migration = readFileSync(
      resolve(process.cwd(), 'server/database/migrations/0018_site_stat_links.sql'),
      'utf8'
    )
    expect(migration).toContain(insertMissingSiteStatsSql())
  })
})

/**
 * The point of site statistics is that no public page carries a figure of its
 * own. Any page or component that renders a stat display must take its figures
 * from useSiteStats (or be handed them by a page that does).
 */
describe('public stat displays', () => {
  const root = process.cwd()
  const STAT_DISPLAY = /<(UiStatGrid|HomeStatsCounter)\b/

  // Handed its figures as a prop by pages/about/the-service.vue (and by the
  // admin preview), which read them from useSiteStats.
  const TAKES_STATS_AS_PROP = ['components/about/TheServiceContent.vue']

  function vueFiles(dir: string): string[] {
    return readdirSync(dir).flatMap((name) => {
      const path = join(dir, name)
      if (statSync(path).isDirectory()) return name === 'admin' ? [] : vueFiles(path)
      return name.endsWith('.vue') ? [path] : []
    })
  }

  const displays = [...vueFiles(join(root, 'pages')), ...vueFiles(join(root, 'components'))]
    .map((path) => ({ file: relative(root, path), source: readFileSync(path, 'utf8') }))
    .filter(({ source }) => STAT_DISPLAY.test(source))

  it('exist on the home page and the About pages', () => {
    expect(displays.map((d) => d.file).sort()).toEqual([
      'components/about/TheServiceContent.vue',
      'pages/about/departmental-profile.vue',
      'pages/about/index.vue',
      'pages/about/management-team/index.vue',
      'pages/about/past-auditors-general.vue',
      'pages/index.vue'
    ])
  })

  it.each(displays)('$file takes its figures from /admin/site-stats', ({ file, source }) => {
    if (TAKES_STATS_AS_PROP.includes(file)) {
      expect(source).toMatch(/stats\?: SiteStat\[\]/)
    } else {
      expect(source).toMatch(/useSiteStats\(/)
    }
    // No figure written into the page: `value: 2295`, `:value="95"`.
    expect(source).not.toMatch(/\bvalue:\s*\d/)
    expect(source).not.toMatch(/:value="\d/)
  })

  it('reads the figures for The Service page from useSiteStats', () => {
    const page = readFileSync(join(root, 'pages/about/the-service.vue'), 'utf8')
    expect(page).toMatch(/useSiteStats\('about_service'\)/)
  })

  /**
   * A page that shows figures has to be rendered where the database is. Built
   * with `nuxt build` (no MySQL) it would carry the built-in figures for good,
   * so it is page-cached at runtime instead — and so is its `_payload.json`,
   * which client-side navigation loads (see CACHED_PAGE_TTLS in nuxt.config.ts).
   */
  describe('pages that show them', () => {
    /** The route a page file serves: pages/about/index.vue → /about. */
    function pageRoute(file: string): string {
      const route = file.replace(/^pages|\.vue$/g, '').replace(/\/index$/, '')
      return route || '/'
    }

    // Components are covered by the page that mounts them (TheServiceContent →
    // /about/the-service).
    const routes = displays.filter((d) => d.file.startsWith('pages/')).map((d) => pageRoute(d.file))

    let prerendered: (string | undefined)[]
    let routeRules: NonNullable<NonNullable<NuxtConfig['nitro']>['routeRules']>

    beforeAll(async () => {
      // The production rules: cachedPage() leaves them empty in dev.
      vi.stubEnv('NODE_ENV', 'production')
      vi.stubGlobal('defineNuxtConfig', (config: NuxtConfig) => config)
      vi.resetModules()
      const config: NuxtConfig = (await import('~/nuxt.config')).default
      vi.unstubAllEnvs()
      prerendered = config.nitro?.prerender?.routes ?? []
      routeRules = config.nitro?.routeRules ?? {}
    })

    it('include /about', () => {
      expect(routes).toContain('/about')
    })

    it.each(routes)('%s is not prerendered at build time', (route) => {
      expect(prerendered).not.toContain(route)
    })

    it.each(routes)('%s and its payload are page-cached at runtime', (route) => {
      const page = routeRules[route]?.cache
      expect(page).toMatchObject({ name: PAGE_CACHE_NAME })

      // An explicit rule, or a `/**` sibling that covers it with the same TTL.
      const payload =
        routeRules[`${route === '/' ? '' : route}/_payload.json`]?.cache ??
        routeRules[`${route}/**`]?.cache
      expect(payload).toEqual(page)
    })
  })
})
