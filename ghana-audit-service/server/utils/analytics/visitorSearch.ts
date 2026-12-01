import { isIP } from 'node:net'

/**
 * How the Abuse tab's "find a visitor" box is matched against
 * bot_signatures:
 *
 * - a whole IP address matches the raw `ip` exactly, so 1.2.3.4 doesn't
 *   also find 1.2.3.45;
 * - a whole 64-character hash matches `ip_hash` or `ua_hash` exactly (how the
 *   timeline links to a visitor whose IP is anonymised);
 * - anything else is a partial match on the IP or either hash.
 *
 * An IP is deliberately never hashed to search `ip_hash`: that would let an
 * admin check whether a known IP used CitizensEye, whose rows keep only the
 * hash (see ANONYMIZED_IP_ROUTE_PREFIXES in fingerprint.ts).
 */
export type VisitorSearch =
  | { type: 'ip'; value: string }
  | { type: 'hash'; value: string }
  | { type: 'partial'; pattern: string }

const HASH_RE = /^[0-9a-f]{64}$/i

export function parseVisitorSearch(raw: unknown): VisitorSearch | null {
  if (typeof raw !== 'string') return null
  const value = raw.trim()
  if (!value) return null
  if (isIP(value)) return { type: 'ip', value }
  if (HASH_RE.test(value)) return { type: 'hash', value: value.toLowerCase() }
  // Escape LIKE wildcards so '_' or '%' in the input match themselves.
  const escaped = value.slice(0, 64).replace(/[\\%_]/g, '\\$&')
  return { type: 'partial', pattern: `%${escaped}%` }
}
