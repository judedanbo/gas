/**
 * The Abuse tab's export of abusive IPs, for a firewall, the ingress
 * deny list or a report. Only visitors classified 'abusive' (by the detector
 * or by hand) whose raw IP is known are included.
 *
 * - 'txt': each IP once, one per line, nothing else — the shape blocklist
 *   tools take as is.
 * - 'csv': one row per visitor (IP + browser), with why it is listed.
 */

export type ExportFormat = 'txt' | 'csv'

export interface ExportRow {
  ip: string
  uaFamily: string
  score: number
  setManually: boolean
  reasons: string[] | null
  notes: string | null
  lastSeen: Date | string
  country: string | null
  asn: number | null
  totalRequests: number
}

export function toPlainList(rows: ExportRow[]): string {
  const ips = [...new Set(rows.map((r) => r.ip))].sort()
  return ips.length ? `${ips.join('\n')}\n` : ''
}

const CSV_COLUMNS = [
  'ip',
  'ua_family',
  'score',
  'set_manually',
  'reasons',
  'note',
  'last_seen',
  'country',
  'asn',
  'total_requests'
] as const

/**
 * Quote a CSV cell. A cell a spreadsheet would read as a formula (starting
 * with = + - @ or a tab/return) gets a leading apostrophe, so opening the
 * file never runs anything an attacker put in, say, a note.
 */
export function csvCell(value: unknown): string {
  let text = value == null ? '' : String(value)
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`
  return /[",\r\n]/.test(text) || text !== text.trim() ? `"${text.replace(/"/g, '""')}"` : text
}

export function toCsv(rows: ExportRow[]): string {
  const lines = [CSV_COLUMNS.join(',')]
  for (const r of rows) {
    lines.push(
      [
        r.ip,
        r.uaFamily,
        r.score,
        r.setManually ? 'yes' : 'no',
        (r.reasons ?? []).join('; '),
        r.notes ?? '',
        r.lastSeen instanceof Date ? r.lastSeen.toISOString() : r.lastSeen,
        r.country ?? '',
        r.asn ?? '',
        r.totalRequests
      ]
        .map(csvCell)
        .join(',')
    )
  }
  return `${lines.join('\r\n')}\r\n`
}

export function exportFileName(format: ExportFormat, now: Date = new Date()): string {
  return `abusive-ips-${now.toISOString().slice(0, 10)}.${format}`
}
