import { createError, defineEventHandler, getRouterParam } from 'h3'
import { sendStoredFile } from '../../../utils/fileDownload'
import { findSiteDocument } from '~/utils/siteDocuments'

/**
 * GET /api/downloads/documents/{slug}
 *
 * A document that ships with the site (utils/siteDocuments.ts), e.g. the
 * Strategic Plan. Only slugs in that list are served; the file itself is read
 * from Blob storage if it has been migrated there, otherwise from the build's
 * public directory.
 *
 * Counted against the per-IP download limits like every other path under
 * /api/downloads (server/middleware/rateLimit.ts).
 */
export default defineEventHandler(async (event) => {
  const slug = getRouterParam(event, 'slug')
  const document = slug ? findSiteDocument(slug) : undefined
  if (!document) {
    throw createError({ statusCode: 404, statusMessage: 'Document not found' })
  }

  const sent = await sendStoredFile(event, {
    fileUrl: document.fileUrl,
    baseName: document.slug,
    record: { kind: 'document', targetId: document.id, slug: document.slug }
  })
  if (!sent) {
    throw createError({ statusCode: 404, statusMessage: 'Document not available' })
  }
})
