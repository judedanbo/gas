import { describe, it, expect } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  SITE_DOCUMENTS,
  findSiteDocument,
  siteDocumentDownloadUrl,
  type SiteDocumentCover
} from '~/utils/siteDocuments'

const documents = Object.values(SITE_DOCUMENTS)

/** Width and height from a JPEG's start-of-frame segment. */
function jpegSize(file: Buffer): { width: number; height: number } | null {
  let offset = 2
  while (offset + 9 < file.length && file[offset] === 0xff) {
    const marker = file[offset + 1] ?? 0
    const isFrame = marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)
    if (isFrame) {
      return { height: file.readUInt16BE(offset + 5), width: file.readUInt16BE(offset + 7) }
    }
    offset += 2 + file.readUInt16BE(offset + 2)
  }
  return null
}

describe('site documents', () => {
  it.each(documents)('$slug is a file that ships in public/', ({ fileUrl }) => {
    expect(existsSync(resolve(process.cwd(), 'public', fileUrl.replace(/^\/+/, '')))).toBe(true)
  })

  it('ships the cover picture of a document that has one, at the size it states', () => {
    for (const document of documents) {
      const cover: SiteDocumentCover | undefined = document.cover
      if (!cover) continue
      // An ordinary static asset: never in a download-only folder.
      expect(cover.url).toMatch(/^\/images\//)
      expect(cover.alt.trim()).not.toBe('')
      const file = readFileSync(resolve(process.cwd(), 'public', cover.url.replace(/^\/+/, '')))
      expect(jpegSize(file)).toEqual({ width: cover.width, height: cover.height })
    }
  })

  it('gives every document its own id and address', () => {
    expect(new Set(documents.map((d) => d.id)).size).toBe(documents.length)
    expect(new Set(documents.map((d) => d.slug)).size).toBe(documents.length)
    for (const document of documents) {
      expect(document.slug).toMatch(/^[a-z0-9-]+$/)
      expect(findSiteDocument(document.slug)).toBe(document)
    }
  })

  it('links to the metered download endpoint, not to the stored file', () => {
    expect(siteDocumentDownloadUrl(SITE_DOCUMENTS.strategicPlan)).toBe(
      '/api/downloads/documents/gas-strategic-plan-2026-2030'
    )
    expect(findSiteDocument('no-such-document')).toBeUndefined()
  })

  it('is what the Strategic Plan page offers for download', () => {
    const page = readFileSync(
      resolve(process.cwd(), 'pages/publications/strategic-plan.vue'),
      'utf8'
    )

    expect(page).toContain('siteDocumentDownloadUrl(SITE_DOCUMENTS.strategicPlan)')
    // A direct link to the PDF is refused or broken in production.
    expect(page).not.toMatch(/['"`]\/uploads\/publications\//)
    // Its cover, on the other hand, is shown from the same entry.
    expect(page).toContain('SITE_DOCUMENTS.strategicPlan.cover')
  })
})
