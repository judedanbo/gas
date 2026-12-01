import { requirePermission } from '../../../utils/adminHelpers'
import { getPool } from '../../../database'
import { severityFromRank, severityRankSql } from '../../../utils/analytics/severity'

const WINDOW_HOURS: Record<string, number> = {
  '24h': 24,
  '7d': 24 * 7,
  '30d': 24 * 30
}

/**
 * Fuzz-attempt leaderboard for the Abuse tab.
 *
 * Aggregates abuse_incidents WHERE kind = 'fuzz_attempt' grouped by
 * (ip_hash, ua_hash) over a time window, joined to bot_signatures for
 * country / ua_family / current classification context. Each row carries
 * the sender's worst severity and the match family of its latest attempt,
 * so admins can tell at a glance whether they're looking at SQLi vs XSS vs
 * path-traversal fuzzers. The worst senders come first: by severity, then
 * by number of attempts.
 *
 * Query params:
 *   window: '24h' | '7d' | '30d' (default '7d')
 */

const QUERY = `
  SELECT
    ai.ip_hash,
    MAX(ai.ip) AS ip,
    ai.ua_hash,
    bs.ua_family,
    bs.country,
    bs.classification,
    COUNT(*) AS count,
    -- Worst severity, ranked numerically: MAX() on the text would sort
    -- alphabetically and rank 'critical' below 'info' (see severity.ts).
    MAX(${severityRankSql('ai.severity')}) AS severity_rank,
    MAX(ai.ts) AS last_seen,
    -- top_kind: match family of the most recent incident, from
    -- details->>'$.matches[0].kind' (the first match per incident is the
    -- highest-severity one — see fuzzPatterns.ts).
    SUBSTRING_INDEX(
      GROUP_CONCAT(
        JSON_UNQUOTE(JSON_EXTRACT(ai.details, '$.matches[0].kind'))
        ORDER BY ai.ts DESC
        SEPARATOR ','
      ),
      ',',
      1
    ) AS top_kind
  FROM abuse_incidents ai
  LEFT JOIN bot_signatures bs
    ON bs.ip_hash = ai.ip_hash AND bs.ua_hash = ai.ua_hash
  WHERE ai.kind = 'fuzz_attempt'
    AND ai.ts >= (NOW() - INTERVAL ? HOUR)
  GROUP BY ai.ip_hash, ai.ua_hash, bs.ua_family, bs.country, bs.classification
  ORDER BY severity_rank DESC, count DESC, last_seen DESC
  LIMIT 20
`

interface QueryRow {
  ip_hash: string
  ip: string | null
  ua_hash: string
  ua_family: string | null
  country: string | null
  classification: string | null
  count: number
  severity_rank: number | string
  top_kind: string | null
  last_seen: Date | string
}

export default defineEventHandler(async (event) => {
  requirePermission(event, 'read')
  const query = getQuery(event)
  const windowKey = typeof query.window === 'string' ? query.window : '7d'
  const hours = WINDOW_HOURS[windowKey] ?? WINDOW_HOURS['7d']

  const pool = getPool()
  const [rows] = (await pool.query(QUERY, [hours])) as [QueryRow[], unknown]

  return {
    windowHours: hours,
    items: rows.map((r) => ({
      ipHash: r.ip_hash,
      ip: r.ip ?? null,
      uaHash: r.ua_hash,
      uaFamily: r.ua_family ?? 'unknown',
      country: r.country ?? null,
      classification: r.classification ?? null,
      count: Number(r.count),
      topSeverity: severityFromRank(r.severity_rank),
      topKind: r.top_kind ?? null,
      lastSeen: r.last_seen instanceof Date ? r.last_seen.toISOString() : String(r.last_seen)
    }))
  }
})
