/**
 * SQL that adds whichever of the fixed site statistics (DEFAULT_SITE_STATS in
 * utils/siteStats.ts) a database does not have yet. Rows that exist are left
 * exactly as they are, so it never undoes an admin's edit.
 *
 * Migration 0018_site_stat_links ends with exactly these statements
 * (tests/unit/utils/siteStats.test.ts checks the two stay in step) and the
 * seed script runs them too.
 */
import { DEFAULT_SITE_STATS } from '../../../../utils/siteStats'

/** Marks the end of a statement in a Drizzle migration file. */
export const STATEMENT_BREAKPOINT = '--> statement-breakpoint\n'

const quote = (value: string | null | undefined) =>
  value == null || value === '' ? 'NULL' : `'${value.replace(/\\/g, '\\\\').replace(/'/g, "''")}'`

/** One INSERT per figure, each a no-op when a row with that stat_key exists. */
export function insertMissingSiteStatsStatements(): string[] {
  return DEFAULT_SITE_STATS.map(
    (stat) =>
      'INSERT INTO `site_stats` (`section`, `stat_key`, `label`, `suffix`, `icon`, `display_order`, `source`, `hr_metric_key`, `linked_stat_key`, `manual_value`) SELECT ' +
      [
        quote(stat.section),
        quote(stat.statKey),
        quote(stat.label),
        quote(stat.suffix),
        quote(stat.icon),
        stat.displayOrder,
        quote(stat.source),
        quote(stat.hrMetricKey),
        quote(stat.linkedStatKey),
        stat.value
      ].join(', ') +
      ` FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM \`site_stats\` WHERE \`stat_key\` = ${quote(stat.statKey)});`
  )
}

export function insertMissingSiteStatsSql(): string {
  return insertMissingSiteStatsStatements().join(STATEMENT_BREAKPOINT)
}
