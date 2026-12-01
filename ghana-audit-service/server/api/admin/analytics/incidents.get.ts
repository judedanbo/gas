import { and, desc, eq, inArray, sql, type SQL } from 'drizzle-orm'
import { requirePermission, parsePagination } from '../../../utils/adminHelpers'
import { getDatabase, schema } from '../../../database'
import { isSeverity, severitiesAtLeast } from '../../../utils/analytics/severity'

const ALLOWED_KINDS = new Set([
  'rate_limit_api',
  'rate_limit_download',
  'rate_limit_form',
  'failed_login',
  'probing_path',
  // Before the detector recorded signature_abusive it recorded crawl_burst,
  // once an hour while a visitor stayed abusive. Kept for those older rows.
  'crawl_burst',
  'fuzz_attempt',
  'signature_abusive'
])

const WINDOW_HOURS: Record<string, number> = {
  '24h': 24,
  '7d': 24 * 7,
  '30d': 24 * 30,
  '90d': 24 * 90
}

/**
 * Paginated abuse_incidents list for the Abuse tab timeline.
 *
 * Query params:
 *   kind:     filter to one of the allowed kinds
 *   severity: 'info' | 'warning' | 'critical' (exactly this one)
 *   minSeverity: 'info' | 'warning' | 'critical' (this one and worse)
 *   window:   '24h' | '7d' | '30d' | '90d' (default '7d')
 *   ipHash:   filter to a specific signature
 *   group:    '1' to fold repeats together (see below)
 *   page / perPage
 *
 * Grouped, each item stands for the incidents of one kind and severity from
 * one IP within the same hour — a scanner trying fifty paths is one row, not
 * fifty. An item is that group's latest incident plus `count`, `firstTs`,
 * up to three of its paths (`routePaths`) and how many distinct paths it hit
 * (`distinctPaths`); paging is by group, and meta.incidents counts the
 * incidents behind them. Ungrouped items carry count 1.
 */
export default defineEventHandler(async (event) => {
  requirePermission(event, 'read')
  const db = getDatabase()
  const query = getQuery(event)
  const { page, perPage, offset } = parsePagination(query as Record<string, unknown>)

  const conds = []
  const windowKey = typeof query.window === 'string' ? query.window : '7d'
  const hours = WINDOW_HOURS[windowKey] ?? WINDOW_HOURS['7d']
  conds.push(sql`${schema.abuseIncidents.ts} >= (NOW() - INTERVAL ${sql.raw(String(hours))} HOUR)`)

  if (typeof query.kind === 'string' && ALLOWED_KINDS.has(query.kind)) {
    conds.push(eq(schema.abuseIncidents.kind, query.kind))
  }
  if (isSeverity(query.severity)) {
    conds.push(eq(schema.abuseIncidents.severity, query.severity))
  }
  if (isSeverity(query.minSeverity) && query.minSeverity !== 'info') {
    conds.push(inArray(schema.abuseIncidents.severity, severitiesAtLeast(query.minSeverity)))
  }
  if (typeof query.ipHash === 'string' && query.ipHash) {
    conds.push(eq(schema.abuseIncidents.ipHash, query.ipHash.slice(0, 64)))
  }
  if (typeof query.ip === 'string' && query.ip) {
    conds.push(eq(schema.abuseIncidents.ip, query.ip.slice(0, 45)))
  }

  const where = and(...conds)

  if (query.group === '1' || query.group === 'true') {
    return await loadGroups(where, { page, perPage, offset, hours })
  }

  const [{ total }] = await db
    .select({ total: sql<number>`COUNT(*)` })
    .from(schema.abuseIncidents)
    .where(where)

  const items = await db
    .select({
      id: schema.abuseIncidents.id,
      ts: schema.abuseIncidents.ts,
      kind: schema.abuseIncidents.kind,
      severity: schema.abuseIncidents.severity,
      ipHash: schema.abuseIncidents.ipHash,
      ip: schema.abuseIncidents.ip,
      uaHash: schema.abuseIncidents.uaHash,
      routePattern: schema.abuseIncidents.routePattern,
      routePath: schema.abuseIncidents.routePath,
      details: schema.abuseIncidents.details
    })
    .from(schema.abuseIncidents)
    .where(where)
    .orderBy(desc(schema.abuseIncidents.ts))
    .limit(perPage)
    .offset(offset)

  return {
    items: items.map((i) => ({
      ...i,
      ts: toIso(i.ts),
      count: 1,
      firstTs: toIso(i.ts),
      routePaths: i.routePath ? [i.routePath] : [],
      distinctPaths: i.routePath ? 1 : 0
    })),
    meta: {
      total: Number(total),
      incidents: Number(total),
      grouped: false,
      page,
      perPage,
      lastPage: Math.max(1, Math.ceil(Number(total) / perPage)),
      windowHours: hours
    }
  }
})

const toIso = (d: Date | string) => (d instanceof Date ? d.toISOString() : String(d))

async function loadGroups(
  where: SQL | undefined,
  paging: { page: number; perPage: number; offset: number; hours: number }
) {
  const db = getDatabase()
  const t = schema.abuseIncidents
  // Hours before now: incidents in the same hour share a bucket.
  const hourBucket = sql`FLOOR(TIMESTAMPDIFF(SECOND, ${t.ts}, NOW()) / 3600)`
  const groupColumns = [t.kind, t.severity, t.ipHash, hourBucket] as const

  const counts = db
    .select({ n: sql<number>`COUNT(*)`.as('n') })
    .from(t)
    .where(where)
    .groupBy(...groupColumns)
    .as('g')
  const [totals] = await db
    .select({
      groups: sql<number>`COUNT(*)`,
      incidents: sql<number>`COALESCE(SUM(${counts.n}), 0)`
    })
    .from(counts)

  const groups = await db
    .select({
      // Rows are inserted as they happen, so the highest id is the latest.
      latestId: sql<number>`MAX(${t.id})`,
      count: sql<number>`COUNT(*)`,
      firstTs: sql<Date | string>`MIN(${t.ts})`,
      distinctPaths: sql<number>`COUNT(DISTINCT ${t.routePath})`,
      paths: sql<
        string | null
      >`GROUP_CONCAT(DISTINCT ${t.routePath} ORDER BY ${t.routePath} SEPARATOR '\n')`
    })
    .from(t)
    .where(where)
    .groupBy(...groupColumns)
    .orderBy(sql`MAX(${t.ts}) DESC`)
    .limit(paging.perPage)
    .offset(paging.offset)

  const latestIds = groups.map((g) => Number(g.latestId))
  const latest = latestIds.length
    ? await db
        .select({
          id: t.id,
          ts: t.ts,
          kind: t.kind,
          severity: t.severity,
          ipHash: t.ipHash,
          ip: t.ip,
          uaHash: t.uaHash,
          routePattern: t.routePattern,
          routePath: t.routePath,
          details: t.details
        })
        .from(t)
        .where(inArray(t.id, latestIds))
    : []
  const byId = new Map(latest.map((row) => [row.id, row]))

  const total = Number(totals?.groups ?? 0)
  return {
    items: groups.flatMap((g) => {
      const row = byId.get(Number(g.latestId))
      if (!row) return []
      return [
        {
          ...row,
          ts: toIso(row.ts),
          count: Number(g.count),
          firstTs: toIso(g.firstTs),
          // GROUP_CONCAT stops at 1024 characters; three paths is all we show.
          routePaths: (g.paths ?? '').split('\n').filter(Boolean).slice(0, 3),
          distinctPaths: Number(g.distinctPaths)
        }
      ]
    }),
    meta: {
      total,
      incidents: Number(totals?.incidents ?? 0),
      grouped: true,
      page: paging.page,
      perPage: paging.perPage,
      lastPage: Math.max(1, Math.ceil(total / paging.perPage)),
      windowHours: paging.hours
    }
  }
}
