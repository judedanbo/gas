/**
 * Failed admin sign-ins grouped by the account they were aimed at, for the
 * Abuse tab. The per-visitor score can't see password guessing spread over
 * many IPs; counting per account can. Attempts carry the account's id
 * (details.userId, from login.post.ts) only when the account exists;
 * attempts on unknown addresses and those the login limit refused are
 * counted apart.
 */

export interface SignInAccountRow {
  userId: number
  /** null when the account has since been removed. */
  name: string | null
  role: string | null
  attempts: number
  /** Distinct IPs the attempts came from. */
  ips: number
  /** Attempts that locked the account. */
  lockouts: number
  lastAttempt: string
  /** When the account's current lock ends; null when it isn't locked now. */
  lockedUntil: string | null
}

export interface SignInAttempts {
  windowHours: number
  accounts: SignInAccountRow[]
  unknownAccount: { attempts: number; ips: number }
  /** Attempts the per-IP login limit refused (recorded once a minute per IP). */
  refused: number
}

const REASON = `JSON_UNQUOTE(JSON_EXTRACT(details, '$.reason'))`

export const BY_ACCOUNT_SQL = `
  SELECT a.*, u.name, u.role, u.locked_until
  FROM (
    SELECT
      CAST(JSON_UNQUOTE(JSON_EXTRACT(details, '$.userId')) AS UNSIGNED) AS user_id,
      COUNT(*) AS attempts,
      COUNT(DISTINCT ip_hash) AS ips,
      SUM(severity = 'critical') AS lockouts,
      MAX(ts) AS last_attempt
    FROM abuse_incidents
    WHERE kind = 'failed_login'
      AND ts >= (NOW() - INTERVAL ? HOUR)
      AND JSON_EXTRACT(details, '$.userId') IS NOT NULL
    GROUP BY user_id
  ) a
  LEFT JOIN users u ON u.id = a.user_id
  ORDER BY a.lockouts DESC, a.attempts DESC, a.last_attempt DESC
  LIMIT 20
`

export const UNATTRIBUTED_SQL = `
  SELECT
    COALESCE(SUM(${REASON} = 'user_not_found'), 0) AS unknown_attempts,
    COUNT(DISTINCT CASE WHEN ${REASON} = 'user_not_found' THEN ip_hash END) AS unknown_ips,
    COALESCE(SUM(${REASON} = 'rate_limited'), 0) AS refused
  FROM abuse_incidents
  WHERE kind = 'failed_login' AND ts >= (NOW() - INTERVAL ? HOUR)
`

interface ByAccountRow {
  user_id: number | string
  attempts: number | string
  ips: number | string
  lockouts: number | string | null
  last_attempt: Date | string
  name: string | null
  role: string | null
  locked_until: Date | string | null
}

/** The part of a mysql2 pool this needs; `getPool()` fits. */
interface QueryRunner {
  query(sql: string, values?: unknown[]): Promise<unknown>
}

const toIso = (d: Date | string) => (d instanceof Date ? d.toISOString() : String(d))

export async function loadSignInAttempts(
  pool: QueryRunner,
  windowHours: number,
  now: Date = new Date()
): Promise<SignInAttempts> {
  const [[byAccount], [unattributed]] = (await Promise.all([
    pool.query(BY_ACCOUNT_SQL, [windowHours]),
    pool.query(UNATTRIBUTED_SQL, [windowHours])
  ])) as [[ByAccountRow[], unknown], [Array<Record<string, unknown>>, unknown]]

  const other = unattributed[0] ?? {}
  return {
    windowHours,
    accounts: byAccount.map((r) => {
      // Compared in JS, as login.post.ts does, so the lock reads the same here.
      const lockedUntil = r.locked_until ? new Date(r.locked_until) : null
      return {
        userId: Number(r.user_id),
        name: r.name ?? null,
        role: r.role ?? null,
        attempts: Number(r.attempts),
        ips: Number(r.ips),
        lockouts: Number(r.lockouts ?? 0),
        lastAttempt: toIso(r.last_attempt),
        lockedUntil:
          lockedUntil && lockedUntil.getTime() > now.getTime() ? lockedUntil.toISOString() : null
      }
    }),
    unknownAccount: {
      attempts: Number(other.unknown_attempts ?? 0),
      ips: Number(other.unknown_ips ?? 0)
    },
    refused: Number(other.refused ?? 0)
  }
}
