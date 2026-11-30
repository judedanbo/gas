/**
 * Documents that ship with the site itself: PDFs committed under `public/`
 * and linked from a hand-written page, as opposed to reports, publications and
 * tender documents, which are rows an admin manages.
 *
 * Pages link to them through `/api/downloads/documents/{slug}`
 * (server/api/downloads/documents/[slug].get.ts), not to the file. A direct
 * link is not dependable: paths under `/uploads/publications/` are refused by
 * the rate-limit middleware whenever Nitro's static handler does not answer
 * first, and that handler fails on PDFs in the production image (its manifest
 * still lists the `.br`/`.gz` copies that scripts/strip-pdf-precompression.mjs
 * deletes after the build). The endpoint also meters and records the download
 * like any other.
 *
 * Shared by the server (lookup) and the pages (link).
 */
export interface SiteDocument {
  /** Recorded as download_events.target_id. Never reuse or renumber one. */
  id: number
  /** Address of the download, and the name the file is saved under. */
  slug: string
  /** Where the file lives: its path under `public/`, as a URL. */
  fileUrl: string
}

export const SITE_DOCUMENTS = {
  strategicPlan: {
    id: 1,
    slug: 'gas-strategic-plan-2026-2030',
    fileUrl: '/uploads/publications/gas-strategic-plan-2026-2030.pdf'
  }
} as const satisfies Record<string, SiteDocument>

export function findSiteDocument(slug: string): SiteDocument | undefined {
  return Object.values(SITE_DOCUMENTS).find((document) => document.slug === slug)
}

/** The link a page gives visitors for a site document. */
export function siteDocumentDownloadUrl(document: SiteDocument): string {
  return `/api/downloads/documents/${document.slug}`
}
