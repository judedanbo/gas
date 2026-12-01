/**
 * Incident severities and how to compare them.
 *
 * `abuse_incidents.severity` is a text column, and text sorts alphabetically:
 * 'critical' < 'info' < 'warning'. So `MAX(severity)` or `ORDER BY severity`
 * in SQL ranks SQL injection *below* a stray length anomaly. Anything that
 * picks the worst or orders by severity must go through a numeric rank —
 * `severityRankSql()` in SQL, `severityFromRank()` to turn it back.
 */

export const SEVERITIES = ['info', 'warning', 'critical'] as const
export type Severity = (typeof SEVERITIES)[number]

export function isSeverity(value: unknown): value is Severity {
  return typeof value === 'string' && (SEVERITIES as readonly string[]).includes(value)
}

/**
 * SQL expression ranking a severity column: info 1, warning 2, critical 3
 * (anything unexpected counts as info). `column` is interpolated as-is, so
 * pass a fixed column name, never user input.
 */
export function severityRankSql(column: string): string {
  return `CASE ${column} WHEN 'critical' THEN 3 WHEN 'warning' THEN 2 ELSE 1 END`
}

/** Inverse of `severityRankSql()`; mysql2 may hand the rank back as a string. */
export function severityFromRank(rank: unknown): Severity {
  const n = Number(rank)
  if (n >= 3) return 'critical'
  if (n >= 2) return 'warning'
  return 'info'
}

/** The severities at or above `min`, e.g. warning → ['warning', 'critical']. */
export function severitiesAtLeast(min: Severity): Severity[] {
  return SEVERITIES.slice(SEVERITIES.indexOf(min))
}
