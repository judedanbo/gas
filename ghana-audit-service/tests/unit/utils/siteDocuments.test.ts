import { describe, it, expect } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { SITE_DOCUMENTS, findSiteDocument, siteDocumentDownloadUrl } from '~/utils/siteDocuments'

const documents = Object.values(SITE_DOCUMENTS)

describe('site documents', () => {
  it.each(documents)('$slug is a file that ships in public/', ({ fileUrl }) => {
    expect(existsSync(resolve(process.cwd(), 'public', fileUrl.replace(/^\/+/, '')))).toBe(true)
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
  })
})
