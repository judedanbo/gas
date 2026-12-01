import type { Severity } from './severity'

/**
 * Incidents over time for the Abuse tab's chart, by severity.
 *
 * Buckets line up with whole hours, 3-hour blocks or days (UTC, which is
 * Ghana's time), the latest one being the block in progress. They are
 * counted back in SQL from the end of that block — `FLOOR((seconds ago +
 * seconds until the block ends) / bucket)` — so the database's time zone
 * never matters: bucket 0 is the latest. The chart reads them oldest first,
 * each with its start time.
 */

export interface TrendWindow {
  hours: number
  bucketMinutes: number
}

export const TREND_WINDOWS: Record<string, TrendWindow> = {
  '24h': { hours: 24, bucketMinutes: 60 },
  '7d': { hours: 24 * 7, bucketMinutes: 180 },
  '30d': { hours: 24 * 30, bucketMinutes: 24 * 60 }
}

/**
 * Params: seconds until the current block ends, bucket seconds, and how far
 * back the oldest bucket starts (seconds) — see trendQueryParams().
 */
export const TREND_SQL = `
  SELECT
    FLOOR((TIMESTAMPDIFF(SECOND, ts, NOW()) + ?) / ?) AS ago,
    severity,
    COUNT(*) AS n
  FROM abuse_incidents
  WHERE ts >= (NOW() - INTERVAL ? SECOND)
  GROUP BY ago, severity
`

export interface TrendBucket {
  /** ISO time the bucket starts. */
  start: string
  info: number
  warning: number
  critical: number
}

export interface TrendRow {
  ago: number | string
  severity: string
  n: number | string
}

/** When the block in progress ends, and how far off that is. */
export function trendAlignment(window: TrendWindow, now: number = Date.now()) {
  const bucketMs = window.bucketMinutes * 60_000
  const end = Math.floor(now / bucketMs) * bucketMs + bucketMs
  return { end, secondsToEnd: Math.round((end - now) / 1000) }
}

/** TREND_SQL's parameters: only incidents from the oldest bucket's start on. */
export function trendQueryParams(window: TrendWindow, now: number = Date.now()): number[] {
  const { secondsToEnd } = trendAlignment(window, now)
  return [secondsToEnd, window.bucketMinutes * 60, window.hours * 3600 - secondsToEnd]
}

/** Every bucket in the window, oldest first, empty ones as zeros. */
export function fillTrendBuckets(
  rows: TrendRow[],
  window: TrendWindow,
  now: number = Date.now()
): TrendBucket[] {
  const count = Math.ceil((window.hours * 60) / window.bucketMinutes)
  const bucketMs = window.bucketMinutes * 60_000
  const { end } = trendAlignment(window, now)
  const buckets: TrendBucket[] = Array.from({ length: count }, (_, i) => ({
    // Bucket i (oldest first) is (count - 1 - i) buckets before the latest.
    start: new Date(end - (count - i) * bucketMs).toISOString(),
    info: 0,
    warning: 0,
    critical: 0
  }))
  for (const row of rows) {
    // An incident exactly at the window's edge can land one bucket past it.
    const ago = Math.min(Math.max(0, Number(row.ago)), count - 1)
    const severity = (['info', 'warning', 'critical'] as Severity[]).includes(
      row.severity as Severity
    )
      ? (row.severity as Severity)
      : 'info'
    buckets[count - 1 - ago][severity] += Number(row.n)
  }
  return buckets
}
