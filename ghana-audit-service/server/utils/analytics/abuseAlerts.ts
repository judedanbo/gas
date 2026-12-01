import { ABUSE_ALERTS_TASK } from './taskRuns'

/**
 * Email alerts for the Abuse tab: a digest of critical incidents — admin
 * accounts locked by repeated failed sign-ins, SQL-injection and
 * path-traversal payloads — sent to ANALYTICS_ALERT_EMAILS by the
 * analytics:abuse-alerts task every 15 minutes.
 *
 * - Off until ANALYTICS_ALERT_EMAILS and SMTP are both set.
 * - It starts from "now": switching it on never mails old incidents, and it
 *   never reaches back more than 24 hours.
 * - Every pod runs the task. A run claims the incidents it will mail by
 *   moving analytics_task_runs.cursor_id from the value it read to the
 *   newest incident id — a conditional update only one pod can win — so
 *   each incident is mailed once. If sending fails the claim is handed
 *   back, and the next run tries again.
 */

const MAX_LISTED = 20
const MAX_RECIPIENTS = 20
const EMAIL_RE = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/

/** Addresses from ANALYTICS_ALERT_EMAILS: comma, semicolon or space separated. */
export function parseRecipients(raw: string | undefined | null): string[] {
  if (!raw) return []
  const seen = new Set<string>()
  for (const part of raw.split(/[\s,;]+/)) {
    const address = part.trim()
    if (EMAIL_RE.test(address)) seen.add(address.toLowerCase())
  }
  return [...seen].slice(0, MAX_RECIPIENTS)
}

export interface AlertIncident {
  id: number
  /** Unix seconds. */
  at: number
  kind: string
  ip: string | null
  routePath: string | null
  details: unknown
  /** Name of the admin account an attempt targeted, when known. */
  accountName: string | null
}

const FUZZ_LABELS: Record<string, string> = {
  sqli: 'SQL-injection payload',
  path_traversal: 'Path-traversal payload',
  xss: 'Cross-site scripting payload',
  ssrf: 'Server-side request forgery payload',
  encoded_payload: 'Encoded attack payload',
  length_anomaly: 'Oversized input'
}

function detailsOf(incident: AlertIncident): Record<string, unknown> {
  const d = incident.details
  if (typeof d === 'string') {
    try {
      return JSON.parse(d) as Record<string, unknown>
    } catch {
      return {}
    }
  }
  return d && typeof d === 'object' ? (d as Record<string, unknown>) : {}
}

/** One line of the email: what happened, in words. */
export function describeIncident(incident: AlertIncident): string {
  const d = detailsOf(incident)
  if (incident.kind === 'failed_login') {
    return incident.accountName
      ? `Admin account locked after repeated failed sign-ins (${incident.accountName})`
      : 'Admin account locked after repeated failed sign-ins'
  }
  if (incident.kind === 'fuzz_attempt') {
    const matches = Array.isArray(d.matches) ? (d.matches as Array<{ kind?: string }>) : []
    const kind = matches[0]?.kind ?? ''
    return FUZZ_LABELS[kind] ?? 'Attack payload'
  }
  return incident.kind
}

function utc(unixSeconds: number): string {
  return `${new Date(unixSeconds * 1000).toISOString().slice(0, 16).replace('T', ' ')} UTC`
}

export function isLockout(incident: AlertIncident): boolean {
  return incident.kind === 'failed_login'
}

/**
 * Subject and body for a batch. `incidents` is newest first and may be cut
 * short; `total` and `lockouts` count the whole batch.
 */
export function composeAlertEmail(params: {
  incidents: AlertIncident[]
  total: number
  lockouts: number
  siteName: string
  siteUrl: string
}): { subject: string; text: string } {
  const { incidents, total, lockouts, siteName } = params
  const others = total - lockouts
  const parts: string[] = []
  if (lockouts) parts.push(`${lockouts} admin account lockout${lockouts === 1 ? '' : 's'}`)
  if (others) parts.push(`${others} attack payload${others === 1 ? '' : 's'}`)
  const subject = `[${siteName}] Critical: ${parts.join(', ')}`

  const listed = incidents.slice(0, MAX_LISTED)
  const lines = listed.map((i) =>
    [utc(i.at), describeIncident(i), i.ip ? `IP ${i.ip}` : null, i.routePath]
      .filter(Boolean)
      .join(' · ')
  )
  if (total > listed.length) lines.push(`…and ${total - listed.length} more.`)

  const abuseUrl = `${params.siteUrl.replace(/\/+$/, '')}/admin/analytics/abuse`
  const text = [
    `${total} critical incident${total === 1 ? ' was' : 's were'} recorded on the ${siteName} website since the last alert:`,
    '',
    ...lines.map((l) => (l.startsWith('…') ? l : `- ${l}`)),
    '',
    `Review them on the Abuse tab: ${abuseUrl}`,
    '',
    'Critical means an admin account was locked after repeated failed sign-ins, or a request carried an SQL-injection or path-traversal payload. Nothing has been blocked automatically.',
    'You receive this because your address is listed in ANALYTICS_ALERT_EMAILS. Alerts are sent at most every 15 minutes.'
  ].join('\n')

  return { subject, text }
}

/** The part of a mysql2 pool this needs; `getPool()` fits. */
interface Executor {
  execute(sql: string, values?: unknown[]): Promise<unknown>
}

type Rows<T> = [T[], unknown]

export interface AlertDeps {
  recipients: string[]
  emailConfigured: boolean
  send: (message: { to: string[]; subject: string; text: string }) => Promise<boolean>
  siteName: string
  siteUrl: string
}

export type AlertResult =
  | { skipped: 'no recipients' | 'email not configured' | 'claimed by another run' }
  | { sent: 0 }
  | { sent: number; lockouts: number }
  | { failed: string }

const PENDING_WHERE = `
  severity = 'critical'
  AND id > ?
  AND ts >= (NOW() - INTERVAL 24 HOUR)
`

export async function runAbuseAlerts(pool: Executor, deps: AlertDeps): Promise<AlertResult> {
  if (!deps.recipients.length) return { skipped: 'no recipients' }
  if (!deps.emailConfigured) return { skipped: 'email not configured' }

  // First run: start from the newest incident, so history is never mailed.
  await pool.execute(
    `INSERT IGNORE INTO analytics_task_runs (task, last_run_at, cursor_id)
     SELECT ?, NOW(3), COALESCE(MAX(id), 0) FROM abuse_incidents`,
    [ABUSE_ALERTS_TASK]
  )
  const [state] = (await pool.execute('SELECT cursor_id FROM analytics_task_runs WHERE task = ?', [
    ABUSE_ALERTS_TASK
  ])) as Rows<{ cursor_id: number | string | null }>
  const cursor = Number(state[0]?.cursor_id ?? 0)

  const [totals] = (await pool.execute(
    `SELECT COUNT(*) AS total, MAX(id) AS max_id,
            COALESCE(SUM(kind = 'failed_login'), 0) AS lockouts
     FROM abuse_incidents WHERE ${PENDING_WHERE}`,
    [cursor]
  )) as Rows<{ total: number | string; max_id: number | string | null; lockouts: number | string }>
  const total = Number(totals[0]?.total ?? 0)
  if (!total) {
    await pool.execute('UPDATE analytics_task_runs SET last_run_at = NOW(3) WHERE task = ?', [
      ABUSE_ALERTS_TASK
    ])
    return { sent: 0 }
  }
  const maxId = Number(totals[0].max_id)
  const lockouts = Number(totals[0].lockouts)

  // Claim: only one run can move the cursor from the value it read.
  const [claim] = (await pool.execute(
    `UPDATE analytics_task_runs SET cursor_id = ?, last_run_at = NOW(3)
     WHERE task = ? AND cursor_id = ?`,
    [maxId, ABUSE_ALERTS_TASK, cursor]
  )) as [{ affectedRows: number }, unknown]
  if (claim.affectedRows !== 1) return { skipped: 'claimed by another run' }

  const [rows] = (await pool.execute(
    `SELECT ai.id, UNIX_TIMESTAMP(ai.ts) AS at, ai.kind, ai.ip, ai.route_path, ai.details,
            u.name AS account_name
     FROM abuse_incidents ai
     LEFT JOIN users u
       ON u.id = CAST(JSON_UNQUOTE(JSON_EXTRACT(ai.details, '$.userId')) AS UNSIGNED)
     WHERE ai.severity = 'critical' AND ai.id > ? AND ai.id <= ?
       AND ai.ts >= (NOW() - INTERVAL 24 HOUR)
     ORDER BY ai.id DESC
     LIMIT ${MAX_LISTED}`,
    [cursor, maxId]
  )) as Rows<{
    id: number
    at: number | string
    kind: string
    ip: string | null
    route_path: string | null
    details: unknown
    account_name: string | null
  }>

  const message = composeAlertEmail({
    incidents: rows.map((r) => ({
      id: Number(r.id),
      at: Number(r.at),
      kind: r.kind,
      ip: r.ip,
      routePath: r.route_path,
      details: r.details,
      accountName: r.account_name
    })),
    total,
    lockouts,
    siteName: deps.siteName,
    siteUrl: deps.siteUrl
  })

  try {
    const sent = await deps.send({ to: deps.recipients, ...message })
    if (!sent) throw new Error('email not configured')
    return { sent: total, lockouts }
  } catch (err) {
    // Hand the claim back so the next run mails these incidents.
    await pool.execute(
      'UPDATE analytics_task_runs SET cursor_id = ? WHERE task = ? AND cursor_id = ?',
      [cursor, ABUSE_ALERTS_TASK, maxId]
    )
    return { failed: (err as Error).message }
  }
}
