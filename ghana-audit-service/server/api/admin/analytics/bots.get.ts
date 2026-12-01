import { and, desc, eq, gte, inArray, like, or, sql } from 'drizzle-orm'
import { requirePermission, parsePagination } from '../../../utils/adminHelpers'
import { getDatabase, schema } from '../../../database'
import { parseVisitorSearch } from '../../../utils/analytics/visitorSearch'

const ALLOWED_CLASS = new Set(['clean', 'crawler', 'suspicious', 'abusive', 'safe-allowlist'])

/**
 * Bot-signature leaderboard for the Abuse tab.
 *
 * Query params:
 *   classification: filter to one of clean | crawler | suspicious | abusive
 *                   | safe-allowlist, or 'all' for every class
 *                   (default: suspicious + abusive — a visitor someone marked
 *                   safe leaves the default view)
 *   minScore:       0..100 (default 0)
 *   q:              find a visitor: a whole IP or hash matches exactly,
 *                   anything else is a substring match on the IP or either
 *                   hash (see visitorSearch.ts)
 *   page / perPage: standard pagination (default 20, max 100)
 */
export default defineEventHandler(async (event) => {
  requirePermission(event, 'read')
  const db = getDatabase()
  const query = getQuery(event)
  const { page, perPage, offset } = parsePagination(query as Record<string, unknown>)

  const conds = []
  const classification =
    typeof query.classification === 'string' && ALLOWED_CLASS.has(query.classification)
      ? query.classification
      : null
  if (classification) {
    conds.push(eq(schema.botSignatures.classification, classification))
  } else if (query.classification !== 'all') {
    conds.push(inArray(schema.botSignatures.classification, ['suspicious', 'abusive']))
  }
  const minScore = Math.max(0, Math.min(100, Number(query.minScore) || 0))
  if (minScore > 0) conds.push(gte(schema.botSignatures.score, minScore))

  const search = parseVisitorSearch(query.q)
  if (search?.type === 'ip') {
    conds.push(eq(schema.botSignatures.ip, search.value))
  } else if (search?.type === 'hash') {
    conds.push(
      or(
        eq(schema.botSignatures.ipHash, search.value),
        eq(schema.botSignatures.uaHash, search.value)
      )!
    )
  } else if (search) {
    conds.push(
      or(
        like(schema.botSignatures.ip, search.pattern),
        like(schema.botSignatures.ipHash, search.pattern),
        like(schema.botSignatures.uaHash, search.pattern)
      )!
    )
  }

  const where = conds.length ? and(...conds) : undefined

  const [{ total }] = await db
    .select({ total: sql<number>`COUNT(*)` })
    .from(schema.botSignatures)
    .where(where)

  const items = await db
    .select({
      id: schema.botSignatures.id,
      ipHash: schema.botSignatures.ipHash,
      ip: schema.botSignatures.ip,
      uaHash: schema.botSignatures.uaHash,
      uaFamily: schema.botSignatures.uaFamily,
      uaSample: schema.botSignatures.uaSample,
      firstSeen: schema.botSignatures.firstSeen,
      lastSeen: schema.botSignatures.lastSeen,
      totalRequests: schema.botSignatures.totalRequests,
      distinctRoutes24h: schema.botSignatures.distinctRoutes24h,
      rateLimitHits24h: schema.botSignatures.rateLimitHits24h,
      failedLogins24h: schema.botSignatures.failedLogins24h,
      score: schema.botSignatures.score,
      reasons: schema.botSignatures.reasons,
      classification: schema.botSignatures.classification,
      notes: schema.botSignatures.notes,
      decidedBy: schema.botSignatures.decidedBy,
      // Who set the classification by hand (null for the detector's own).
      decidedByName: schema.users.name,
      decidedAt: schema.botSignatures.decidedAt,
      country: schema.botSignatures.country,
      asn: schema.botSignatures.asn
    })
    .from(schema.botSignatures)
    .leftJoin(schema.users, eq(schema.users.id, schema.botSignatures.decidedBy))
    .where(where)
    .orderBy(desc(schema.botSignatures.score), desc(schema.botSignatures.lastSeen))
    .limit(perPage)
    .offset(offset)

  return {
    items: items.map((s) => ({
      ...s,
      firstSeen: s.firstSeen instanceof Date ? s.firstSeen.toISOString() : s.firstSeen,
      lastSeen: s.lastSeen instanceof Date ? s.lastSeen.toISOString() : s.lastSeen,
      decidedAt: s.decidedAt instanceof Date ? s.decidedAt.toISOString() : s.decidedAt
    })),
    meta: {
      total: Number(total),
      page,
      perPage,
      lastPage: Math.max(1, Math.ceil(Number(total) / perPage))
    }
  }
})
