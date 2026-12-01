/**
 * The figures at the top of the Abuse tab: what happened in the last 24 hours,
 * each next to the 24 hours before so a change stands out.
 *
 * Each figure is its own query so it can use the (severity, ts) or (kind, ts)
 * index on abuse_incidents — a flood of info-level rate-limit incidents never
 * has to be scanned to count the few that matter.
 */

export interface PeriodCount {
  /** The last 24 hours. */
  current: number
  /** The 24 hours before that. */
  previous: number
}

export interface AbuseSummary {
  windowHours: number
  /** Critical incidents of any kind. */
  critical: PeriodCount
  /** Visitors the detector moved into 'abusive' (signature_abusive). */
  newlyAbusive: PeriodCount
  /** Failed admin sign-ins; `lockouts` are the ones that locked an account. */
  failedLogins: PeriodCount & { lockouts: PeriodCount }
  /** Distinct visitors (IP + browser) that sent fuzzing payloads. */
  fuzzSenders: PeriodCount
}

export const SUMMARY_WINDOW_HOURS = 24

const IN_CURRENT = `(ts >= (NOW() - INTERVAL ${SUMMARY_WINDOW_HOURS} HOUR))`
const IN_BOTH = `ts >= (NOW() - INTERVAL ${SUMMARY_WINDOW_HOURS * 2} HOUR)`
const VISITOR = `CONCAT(COALESCE(ip_hash, ''), ':', COALESCE(ua_hash, ''))`

const countIncidents = (where: string) => `
  SELECT
    COALESCE(SUM(${IN_CURRENT}), 0) AS current,
    COALESCE(SUM(NOT ${IN_CURRENT}), 0) AS previous
  FROM abuse_incidents
  WHERE ${where} AND ${IN_BOTH}
`

const countVisitors = (where: string) => `
  SELECT
    COUNT(DISTINCT CASE WHEN ${IN_CURRENT} THEN ${VISITOR} END) AS current,
    COUNT(DISTINCT CASE WHEN NOT ${IN_CURRENT} THEN ${VISITOR} END) AS previous
  FROM abuse_incidents
  WHERE ${where} AND ${IN_BOTH}
`

export const ABUSE_SUMMARY_SQL = {
  critical: countIncidents(`severity = 'critical'`),
  newlyAbusive: countVisitors(`kind = 'signature_abusive'`),
  // Only the attempt that locks an account is recorded as critical
  // (login.post.ts), so that is what counts as a lockout.
  failedLogins: `
    SELECT
      COALESCE(SUM(${IN_CURRENT}), 0) AS current,
      COALESCE(SUM(NOT ${IN_CURRENT}), 0) AS previous,
      COALESCE(SUM(severity = 'critical' AND ${IN_CURRENT}), 0) AS lockouts_current,
      COALESCE(SUM(severity = 'critical' AND NOT ${IN_CURRENT}), 0) AS lockouts_previous
    FROM abuse_incidents
    WHERE kind = 'failed_login' AND ${IN_BOTH}
  `,
  fuzzSenders: countVisitors(`kind = 'fuzz_attempt'`)
} as const

type CountRow = Record<string, unknown>

// SUM() comes back from mysql2 as a DECIMAL string.
function toCount(value: unknown): number {
  const n = Number(value)
  return Number.isFinite(n) && n > 0 ? Math.round(n) : 0
}

function period(row: CountRow | undefined, prefix = ''): PeriodCount {
  return {
    current: toCount(row?.[`${prefix}current`]),
    previous: toCount(row?.[`${prefix}previous`])
  }
}

/** The part of a mysql2 pool this needs; `getPool()` fits. */
export interface QueryRunner {
  query(sql: string): Promise<unknown>
}

export async function loadAbuseSummary(pool: QueryRunner): Promise<AbuseSummary> {
  const first = async (sql: string): Promise<CountRow | undefined> => {
    const [rows] = (await pool.query(sql)) as [CountRow[], unknown]
    return rows[0]
  }
  const [critical, newlyAbusive, failedLogins, fuzzSenders] = await Promise.all([
    first(ABUSE_SUMMARY_SQL.critical),
    first(ABUSE_SUMMARY_SQL.newlyAbusive),
    first(ABUSE_SUMMARY_SQL.failedLogins),
    first(ABUSE_SUMMARY_SQL.fuzzSenders)
  ])
  return {
    windowHours: SUMMARY_WINDOW_HOURS,
    critical: period(critical),
    newlyAbusive: period(newlyAbusive),
    failedLogins: { ...period(failedLogins), lockouts: period(failedLogins, 'lockouts_') },
    fuzzSenders: period(fuzzSenders)
  }
}
