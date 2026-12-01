import { getRedis } from '../redis'

/**
 * User-Agent samples for the Abuse tab.
 *
 * request_events keeps only a hash of the User-Agent, so by the time the
 * detector creates a bot_signatures row the string itself is gone. The
 * capture middleware hands each UA it sees to `rememberUaSample()`, which
 * keeps one copy per hash for a couple of days; the detector reads them back
 * with `lookupUaSamples()` to fill bot_signatures.ua_sample the first time
 * it is missing.
 *
 * Storage mirrors the rest of analytics: Redis when REDIS_URL is set (shared
 * by every pod), an in-process map otherwise or while Redis is failing. A
 * process writes a given UA at most once an hour, so a busy page costs one
 * Redis write per distinct browser per hour, not one per request.
 *
 * Not called on IP-anonymised routes (CitizensEye): those visitors' rows
 * keep only hashes, the IP as well as the UA.
 */

/** bot_signatures.ua_sample is VARCHAR(512). */
export const UA_SAMPLE_MAX_LENGTH = 512
/** The detector looks back 24h; keep samples a day longer than that. */
const TTL_SECONDS = 2 * 24 * 60 * 60
const REWRITE_AFTER_MS = 60 * 60 * 1000
const MEMORY_CAP = 5_000
const KEY_PREFIX = 'ua-sample:'

/** uaHash → when this process last stored it. */
const lastStored = new Map<string, number>()
/** uaHash → sample, used without Redis (or when a Redis call fails). */
const memorySamples = new Map<string, { sample: string; expiresAt: number }>()

function capped<K, V>(map: Map<K, V>, key: K, value: V): void {
  map.delete(key)
  map.set(key, value)
  if (map.size > MEMORY_CAP) {
    const oldest = map.keys().next().value
    if (oldest !== undefined) map.delete(oldest)
  }
}

function rememberInMemory(uaHash: string, sample: string): void {
  capped(memorySamples, uaHash, { sample, expiresAt: Date.now() + TTL_SECONDS * 1000 })
}

/** Fire-and-forget; never throws (analytics must never break a response). */
export function rememberUaSample(uaHash: string, ua: string): void {
  if (!uaHash || !ua) return
  const now = Date.now()
  const last = lastStored.get(uaHash)
  if (last !== undefined && now - last < REWRITE_AFTER_MS) return
  capped(lastStored, uaHash, now)

  const sample = ua.slice(0, UA_SAMPLE_MAX_LENGTH)
  const redis = getRedis()
  if (!redis) {
    rememberInMemory(uaHash, sample)
    return
  }
  void redis.set(`${KEY_PREFIX}${uaHash}`, sample, 'EX', TTL_SECONDS).catch(() => {
    rememberInMemory(uaHash, sample)
  })
}

/** Samples for the given hashes; hashes with none are left out. */
export async function lookupUaSamples(uaHashes: string[]): Promise<Map<string, string>> {
  const found = new Map<string, string>()
  const wanted = [...new Set(uaHashes.filter(Boolean))]
  if (!wanted.length) return found

  const redis = getRedis()
  if (redis) {
    try {
      for (let i = 0; i < wanted.length; i += 500) {
        const batch = wanted.slice(i, i + 500)
        const values = await redis.mget(...batch.map((h) => `${KEY_PREFIX}${h}`))
        values.forEach((value, j) => {
          if (value) found.set(batch[j], value)
        })
      }
    } catch {
      // Fall through to whatever this process holds.
    }
  }

  const now = Date.now()
  for (const hash of wanted) {
    if (found.has(hash)) continue
    const entry = memorySamples.get(hash)
    if (entry && entry.expiresAt > now) found.set(hash, entry.sample)
  }
  return found
}

/** Test helper. */
export function __resetUaSamplesForTests(): void {
  lastStored.clear()
  memorySamples.clear()
}
