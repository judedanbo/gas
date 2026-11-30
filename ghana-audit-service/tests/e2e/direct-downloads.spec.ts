import { existsSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { test, expect } from '@playwright/test'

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
