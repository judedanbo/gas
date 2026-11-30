/**
 * Documents that ship with the site itself: PDFs committed under `public/`
 * and linked from a hand-written page, as opposed to reports, publications and
 * tender documents, which are rows an admin manages.
 *
 * Pages link to them through `/api/downloads/documents/{slug}`
 * (server/api/downloads/documents/[slug].get.ts), not to the file: a direct
 * request for a PDF under `/uploads/publications/` is refused with 403
 * (BLOCKED_DIRECT_PATHS, server/utils/staticAssets.ts), and the production
 * build keeps that folder out of Nitro's static asset manifest so that the
 * refusal applies to committed files too (modules/download-only-assets.ts).
 * The endpoint meters and records the download like any other.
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
