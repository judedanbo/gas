import type { SiteStat, SiteStatSection } from '~/types'
import type { SiteStatSource } from '../../utils/siteStats'
import { resolveStatValue, statsByKey } from '../../utils/siteStats'

interface DbSiteStat {
  id: number
  section: SiteStatSection
  statKey: string
  label: string
  suffix: string | null
  icon: string | null
  displayOrder: number
  source: SiteStatSource
  hrMetricKey: string | null
  linkedStatKey: string | null
  manualValue: number
  apiValue: number | null
  overrideEnabled: boolean
  apiSyncedAt: Date | string | null
  isActive: boolean
  createdAt: Date | string
  updatedAt: Date | string
}

/**
 * Transform a database site stat row to public API format. `byKey` holds every
 * row, so a linked figure can take its value from the one it follows; the rule
 * itself is resolveStatValue() in utils/siteStats.ts.
 */
export function transformSiteStat(
  stat: DbSiteStat,
  byKey?: ReadonlyMap<string, DbSiteStat>
): SiteStat {
  return {
    section: stat.section,
    statKey: stat.statKey,
    icon: stat.icon || undefined,
    value: resolveStatValue(stat, byKey),
    label: stat.label,
    // HomeStatsCounter requires a string suffix; coerce null to ''.
    suffix: stat.suffix || ''
  }
}

/**
 * Transform every site stat row to the public list: the figures an admin has
 * left switched on, in the order given.
 *
 * Pass all rows, hidden ones included — a figure that is hidden in its own
 * display can still be the one others follow.
 */
export function transformSiteStats(stats: DbSiteStat[]): SiteStat[] {
  const byKey = statsByKey(stats)
  return stats.filter((stat) => stat.isActive).map((stat) => transformSiteStat(stat, byKey))
}
