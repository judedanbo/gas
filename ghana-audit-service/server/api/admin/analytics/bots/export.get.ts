import { and, desc, eq, isNotNull } from 'drizzle-orm'
import { requirePermission } from '../../../../utils/adminHelpers'
import { logAuditAction } from '../../../../utils/auditLogger'
import { getDatabase, schema } from '../../../../database'
import {
  exportFileName,
  toCsv,
  toPlainList,
  type ExportFormat
} from '../../../../utils/analytics/abusiveIpExport'

/**
 * Download the IPs of visitors classified abusive (see abusiveIpExport.ts).
 *
 * Query params:
 *   format: 'txt' (one IP per line, default) | 'csv' (one row per visitor)
 *
 * Classifications block nothing by themselves; this is how an admin takes
 * them to a firewall or the ingress deny list. Each export is audit-logged.
 */
export default defineEventHandler(async (event) => {
  requirePermission(event, 'read')
  const query = getQuery(event)
  const format: ExportFormat = query.format === 'csv' ? 'csv' : 'txt'

  const b = schema.botSignatures
  const rows = await getDatabase()
    .select({
      ip: b.ip,
      uaFamily: b.uaFamily,
      score: b.score,
      decidedBy: b.decidedBy,
      reasons: b.reasons,
      notes: b.notes,
      lastSeen: b.lastSeen,
      country: b.country,
      asn: b.asn,
      totalRequests: b.totalRequests
    })
    .from(b)
    .where(and(eq(b.classification, 'abusive'), isNotNull(b.ip)))
    .orderBy(desc(b.score), desc(b.lastSeen))

  const exportRows = rows.map((r) => ({
    ...r,
    ip: r.ip as string,
    setManually: r.decidedBy != null,
    reasons: Array.isArray(r.reasons) ? r.reasons : null
  }))

  await logAuditAction(event, 'export', 'abusive_ips', null, {
    after: { format, visitors: exportRows.length }
  })

  setHeader(
    event,
    'Content-Type',
    format === 'csv' ? 'text/csv; charset=utf-8' : 'text/plain; charset=utf-8'
  )
  setHeader(event, 'Content-Disposition', `attachment; filename="${exportFileName(format)}"`)
  setHeader(event, 'Cache-Control', 'no-store')
  return format === 'csv' ? toCsv(exportRows) : toPlainList(exportRows)
})
