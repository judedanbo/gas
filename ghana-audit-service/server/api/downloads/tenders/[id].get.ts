import { and, eq, isNull } from 'drizzle-orm'
import { createError, defineEventHandler, getRouterParam, sendRedirect } from 'h3'
import { getDatabase, schema } from '../../../database'
import { sendStoredFile } from '../../../utils/fileDownload'
import { internalError } from '../../../utils/errors'
import { getRedirectAllowedHosts, isRedirectAllowed } from '../../../utils/downloadRedirect'

/**
 * GET /api/downloads/tenders/{id-or-slug}
 *
 * The document attached to a tender. Admin uploads store it next to the
 * publication PDFs (`/uploads/publications/...`, in Azure Blob when that is
 * configured), where direct requests are refused by the rate-limit middleware,
 * so this endpoint is the only way a visitor can fetch it. The public tenders
 * API links here (server/utils/transformTender.ts).
 *
 * Counted against the per-IP download limits like every other path under
 * /api/downloads (server/middleware/rateLimit.ts).
 */
export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')
  if (!id) {
    throw createError({ statusCode: 400, statusMessage: 'Tender ID or slug is required' })
  }

  const idCondition = /^\d+$/.test(id)
    ? eq(schema.tenders.id, Number(id))
    : eq(schema.tenders.slug, id)

  const [tender] = await getDatabase()
    .select({
      id: schema.tenders.id,
      slug: schema.tenders.slug,
      documentUrl: schema.tenders.documentUrl
    })
    .from(schema.tenders)
    // The same visibility rule as the public list (server/api/tenders.ts):
    // every tender that has not been deleted, whatever its status.
    .where(and(idCondition, isNull(schema.tenders.deletedAt)))
    .limit(1)
    .catch((err: unknown) => {
      throw internalError('downloads:tender', err)
    })

  if (!tender?.documentUrl) {
    throw createError({ statusCode: 404, statusMessage: 'Tender document not found' })
  }

  const sent = await sendStoredFile(event, {
    fileUrl: tender.documentUrl,
    baseName: tender.slug,
    record: { kind: 'tender', targetId: tender.id, slug: tender.slug }
  })
  if (sent) return

  // A document kept on another site. documentUrl is admin-controlled, so only
  // allowlisted hosts are redirected to (an open redirect otherwise — the same
  // rule as publications, see utils/downloadRedirect.ts).
  const allowedHosts = getRedirectAllowedHosts(useRuntimeConfig(event).public.siteUrl)
  if (isRedirectAllowed(tender.documentUrl, allowedHosts)) {
    return sendRedirect(event, tender.documentUrl, 302)
  }

  throw createError({ statusCode: 404, statusMessage: 'Tender document not available' })
})
