import type { SiteStat, SiteStatSection } from '~/types'
import { DEFAULT_SITE_STATS } from '~/utils/siteStats'

/**
 * The built-in figures for a section (the values the pages once hard-coded),
 * shown only when the API cannot be reached.
 */
function fallbackStats(section: SiteStatSection): SiteStat[] {
  return DEFAULT_SITE_STATS.filter((stat) => stat.section === section).map((stat) => ({
    section: stat.section,
    statKey: stat.statKey,
    icon: stat.icon ?? undefined,
    value: stat.value,
    label: stat.label,
    suffix: stat.suffix
  }))
}

/**
 * Public consumer of the site statistics edited at /admin/site-stats — the
 * one source for every stat display on the site. Fetches once (SSR-friendly,
 * shared by every call on the page) and returns the figures for a section.
 *
 * The built-in figures are used ONLY when the request genuinely fails (e.g. the
 * database is unreachable) — resilience so a transient outage doesn't blank the
 * page. A successful-but-empty response is authoritative: it means the admin
 * has switched off every figure in the section, so we render nothing rather
 * than resurfacing numbers the admin can't control.
 */
export function useSiteStats(section: SiteStatSection) {
  const { data, pending, error } = useFetch<SiteStat[]>('/api/site-stats', {
    key: 'site-stats',
    default: () => []
  })

  const stats = computed<SiteStat[]>(() => {
    if (error.value) return fallbackStats(section)
    return (data.value ?? []).filter((s) => s.section === section)
  })

  return { stats, pending }
}
