import { requirePermission } from '../../../utils/adminHelpers'
import { getPool } from '../../../database'
import {
  TREND_SQL,
  TREND_WINDOWS,
  fillTrendBuckets,
  trendQueryParams,
  type TrendRow
} from '../../../utils/analytics/incidentTrend'

/**
 * Incidents over time by severity, for the Abuse tab's chart.
 *
 * Query params:
 *   window: '24h' (hourly) | '7d' (3-hourly) | '30d' (daily, UTC); default '7d'
 */
export default defineEventHandler(async (event) => {
  requirePermission(event, 'read')
  const query = getQuery(event)
  const windowKey = typeof query.window === 'string' ? query.window : '7d'
  const window = TREND_WINDOWS[windowKey] ?? TREND_WINDOWS['7d']

  const now = Date.now()
  const [rows] = (await getPool().query(TREND_SQL, trendQueryParams(window, now))) as [
    TrendRow[],
    unknown
  ]
  return {
    windowHours: window.hours,
    bucketMinutes: window.bucketMinutes,
    buckets: fillTrendBuckets(rows, window, now)
  }
})
