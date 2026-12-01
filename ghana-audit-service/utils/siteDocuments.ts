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
 * **A revised document needs a new file name.** In production the file is read
 * from the uploads share (or Blob), and the copy already there is never
 * overwritten: the `seed-public` init container only adds files the share
 * lacks (k8s/base/frontend/deployment.yaml). Commit the new revision under a
 * new name, point `fileUrl` at it and delete the old file; `slug` and `id`
 * stay, so the download address and its statistics carry on. The same holds
 * for a cover image, which is seeded onto the share the same way.
 *
 * Shared by the server (lookup) and the pages (link).
 */

/** A picture of a document's front page, shown beside its download link. */
export interface SiteDocumentCover {
  /** An image under `public/images/` — an ordinary static asset, unlike the document. */
  url: string
  /** Pixel size of the file, so the page can reserve its space. */
  width: number
  height: number
  alt: string
}

export interface SiteDocument {
  /** Recorded as download_events.target_id. Never reuse or renumber one. */
  id: number
  /** Address of the download, and the name the file is saved under. */
  slug: string
  /** Where the file lives: its path under `public/`, as a URL. */
  fileUrl: string
  cover?: SiteDocumentCover
}

export const SITE_DOCUMENTS = {
  strategicPlan: {
    id: 1,
    slug: 'gas-strategic-plan-2026-2030',
    // The revision of 25 November 2026 (v4).
    fileUrl: '/uploads/publications/gas-strategic-plan-2026-2030-v4.pdf',
    // Page 1 of that file, rendered at 1000 px wide.
    cover: {
      url: '/images/publications/strategic-plan-2026-2030-cover.jpg',
      width: 1000,
      height: 1414,
      alt:
        'Cover of the Ghana Audit Service Strategic Plan 2026-2030: a map of Ghana showing the ' +
        'head office in Accra and the regional offices, surrounded by the four strategic goals.'
    }
  }
} as const satisfies Record<string, SiteDocument>

export function findSiteDocument(slug: string): SiteDocument | undefined {
  return Object.values(SITE_DOCUMENTS).find((document) => document.slug === slug)
}

/** The link a page gives visitors for a site document. */
export function siteDocumentDownloadUrl(document: SiteDocument): string {
  return `/api/downloads/documents/${document.slug}`
}
