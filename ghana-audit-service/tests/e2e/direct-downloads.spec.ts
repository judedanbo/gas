import { existsSync, readdirSync, statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { test, expect } from '@playwright/test'
import { SITE_DOCUMENTS, siteDocumentDownloadUrl } from '../../utils/siteDocuments'

/**
 * Direct requests for the publication PDFs that ship in `public/` must be
 * refused the same way whatever the client says it accepts: they are downloads,
 * served only through the metered `/api/downloads/**` links.
 *
 * This is a property of the production build, which no unit test can see.
 * Nitro's static handler answers from a manifest compiled at build time and
 * runs before the middleware that refuses these paths, so a PDF listed there
 * is served to anyone who asks; and when the build deleted the PDF's
 * compressed copies after listing them, a browser (which accepts brotli) got
 * an error while a client sending no Accept-Encoding got the file. See
 * modules/download-only-assets.ts.
 *
 * Needs a production build (`PLAYWRIGHT_WEB_SERVER`, see playwright.config.ts):
 * `nuxt dev` serves `public/` itself, ahead of the app.
 */
const publicationsDir = fileURLToPath(new URL('../../public/uploads/publications', import.meta.url))
const bakedPdfs = existsSync(publicationsDir)
  ? readdirSync(publicationsDir).filter((name) => name.toLowerCase().endsWith('.pdf'))
  : []

const acceptEncodings = [
  ['what a browser sends', 'gzip, deflate, br, zstd'],
  ['gzip only', 'gzip'],
  ['brotli only', 'br'],
  ['no compression', 'identity']
] as const

test.describe('Direct requests for baked publication PDFs', () => {
  test.skip(
    !process.env.PLAYWRIGHT_WEB_SERVER,
    'Needs a production build: nuxt dev serves public/ itself.'
  )
  test.skip(bakedPdfs.length === 0, 'No publication PDF ships with the site.')

  for (const [label, acceptEncoding] of acceptEncodings) {
    test(`are refused with Accept-Encoding: ${acceptEncoding} (${label})`, async ({ request }) => {
      const response = await request.get(`/uploads/publications/${bakedPdfs[0]}`, {
        headers: { 'Accept-Encoding': acceptEncoding }
      })

      expect(response.status()).toBe(403)
      expect(response.headers()['content-type']).toContain('application/json')
      expect(response.headers()['content-encoding']).toBeUndefined()
      expect((await response.json()).message).toMatch(/official download link/i)
    })
  }
})

/**
 * The other half of the same arrangement: a file kept out of the static asset
 * manifest must still be in the build output, where /api/downloads/** reads it
 * whenever it is not in Blob storage. The Strategic Plan is one of those baked
 * PDFs, and its page links to the metered endpoint (utils/siteDocuments.ts).
 */
test.describe('A site document in a download-only folder', () => {
  test.skip(
    !process.env.PLAYWRIGHT_WEB_SERVER,
    'Needs a production build: nuxt dev serves public/ itself.'
  )

  test('is still downloaded through its metered link', async ({ request }) => {
    const plan = SITE_DOCUMENTS.strategicPlan
    const source = fileURLToPath(new URL(`../../public${plan.fileUrl}`, import.meta.url))

    const response = await request.get(siteDocumentDownloadUrl(plan))

    expect(response.status()).toBe(200)
    expect(response.headers()['content-type']).toBe('application/pdf')
    expect(response.headers()['content-disposition']).toBe(
      `attachment; filename="${plan.slug}.pdf"`
    )
    expect((await response.body()).length).toBe(statSync(source).size)
  })
})
