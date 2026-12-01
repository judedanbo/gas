/**
 * Plain-English labels for the detector's score reasons (server/utils/
 * analytics/score.ts and the decay task), for the Abuse tab. A reason code
 * looks like `fuzz_attempt(3):+50`: a signal, an optional count in
 * parentheses, and the points it added (or took away).
 *
 * The admin is English-only, so the wording lives here rather than in the
 * locale files. An unknown code is shown as it is.
 */

export interface DescribedReason {
  label: string
  /** e.g. "+50" or "−68"; null when the code carries none. */
  points: string | null
}

const REASON_RE = /^([a-z0-9_]+)(?:\(([^)]*)\))?(?::([+-]\d+))?$/

function plural(n: number, one: string, many: string): string {
  return `${n.toLocaleString('en')} ${n === 1 ? one : many}`
}

const LABELS: Record<string, (count: number | null) => string> = {
  known_crawler_ua: () => 'Known search-engine or crawler browser string',
  scripted_ua: () => 'Browser string of a script or tool (curl, python, …)',
  empty_ua: () => 'No browser string at all',
  crawl_signature: (n) =>
    `Visited ${n === null ? 'many' : plural(n, 'route', 'different routes')} in 24 hours`,
  rate_limit_hits: (n) => `Hit a rate limit${n === null ? '' : ` ${plural(n, 'time', 'times')}`}`,
  probing_path_hit: (n) =>
    `Tried scanner paths such as /.env or /wp-login.php${n === null ? '' : ` (${plural(n, 'hit', 'hits')})`}`,
  credential_pressure: (n) =>
    `${n === null ? 'Several' : plural(n, 'failed admin sign-in', 'failed admin sign-ins')}`,
  download_burst: (n) => `${n === null ? 'Many' : plural(n, 'download', 'downloads')} in 24 hours`,
  hosting_asn: (n) => `Comes from a hosting or cloud network${n === null ? '' : ` (AS${n})`}`,
  missing_accept_language: () => 'Sent no Accept-Language header',
  missing_accept_encoding: () => 'Sent no Accept-Encoding header',
  http_1_0: () => 'Used HTTP/1.0',
  fuzz_attempt: (n) =>
    `Sent attack payloads (SQL injection, XSS, …)${n === null ? '' : ` ${plural(n, 'time', 'times')}`}`,
  inactive_halved: () => 'Score halved after a week without activity'
}

export function describeReason(code: string): DescribedReason {
  const match = REASON_RE.exec(code.trim())
  if (!match) return { label: code, points: null }
  const [, signal, rawCount, rawPoints] = match
  const describe = LABELS[signal]
  // Counts look like "3", "60_routes" or "5_failed": take the leading number.
  const count = rawCount !== undefined && /^\d+/.test(rawCount) ? parseInt(rawCount, 10) : null
  const points = rawPoints ? rawPoints.replace('-', '−') : null
  if (!describe) return { label: code, points }
  return { label: describe(count), points }
}
