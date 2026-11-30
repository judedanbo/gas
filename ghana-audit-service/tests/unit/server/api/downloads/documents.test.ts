import { describe, it, expect, vi, beforeAll, afterAll, beforeEach, afterEach } from 'vitest'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { ContainerClient } from '@azure/storage-blob'
import { getDatabase } from '~/server/database'
import { resolvePublicAsset } from '~/server/utils/publicFiles'
import { __resetBlobForTests, __setContainerClientForTests } from '~/server/utils/blobStorage'
import { SITE_DOCUMENTS, siteDocumentDownloadUrl } from '~/utils/siteDocuments'
import { fakeBlobContainer, serveDownloads } from '../../../../helpers/downloadServer'

// The real handler behind a real HTTP server. Only the database (for the
// download log), the Blob container and the location of the public directory
// are replaced.
vi.mock('~/server/database', async () => ({
  getDatabase: vi.fn(),
  schema: await vi.importActual('~/server/database/schema')
}))
vi.mock('~/server/utils/publicFiles', () => ({ resolvePublicAsset: vi.fn() }))
vi.mock('~/server/utils/analytics/geoip', () => ({
  getGeoIp: vi.fn(() => ({ country: null, asn: null }))
}))

const { default: documentDownload } = await import('~/server/api/downloads/documents/[slug].get')

const PLAN = SITE_DOCUMENTS.strategicPlan
const PLAN_URL = siteDocumentDownloadUrl(PLAN)
const CONTENT = Buffer.from('%PDF-1.5 strategic plan 2026-2030 '.repeat(2000))

let downloadRows: Array<Record<string, unknown>> = []
let insertDone: Promise<void>
let resolveInsert: () => void

let server: Awaited<ReturnType<typeof serveDownloads>>
let dir: string

beforeAll(async () => {
  server = await serveDownloads('/api/downloads/documents/:slug', documentDownload)
})

afterAll(async () => {
  await server.close()
})

beforeEach(() => {
  downloadRows = []
  insertDone = new Promise((resolve) => (resolveInsert = resolve))
  dir = mkdtempSync(join(tmpdir(), 'gas-document-download-'))
  vi.mocked(getDatabase).mockReturnValue({
    insert: () => ({
      values: async (values: Record<string, unknown>) => {
        downloadRows.push(values)
        resolveInsert()
      }
    })
  } as never)
  vi.mocked(resolvePublicAsset).mockReturnValue(null)
  __setContainerClientForTests(null)
})

afterEach(() => {
  __resetBlobForTests()
  rmSync(dir, { recursive: true, force: true })
})

/** Put the plan where the build leaves it: in the public directory. */
function shipWithTheSite() {
  const path = join(dir, 'plan.pdf')
  writeFileSync(path, CONTENT)
  vi.mocked(resolvePublicAsset).mockImplementation((url) => (url === PLAN.fileUrl ? path : null))
}

describe('GET /api/downloads/documents/[slug]', () => {
  it('sends the Strategic Plan from the public directory as a file to save', async () => {
    shipWithTheSite()

    const reply = await server.get(PLAN_URL)

    expect(reply.status).toBe(200)
    expect(reply.body.equals(CONTENT)).toBe(true)
    expect(reply.headers['content-type']).toBe('application/pdf')
    expect(reply.headers['content-disposition']).toBe(
      'attachment; filename="gas-strategic-plan-2026-2030.pdf"'
    )
    expect(Number(reply.headers['content-length'])).toBe(CONTENT.length)
    expect(reply.headers['cache-control']).toContain('no-store')
  })

  it('prefers the copy in Blob storage once the file has been migrated there', async () => {
    const blob = fakeBlobContainer({ [PLAN.fileUrl.slice(1)]: CONTENT })
    __setContainerClientForTests(blob.client as unknown as ContainerClient)

    const reply = await server.get(PLAN_URL)

    expect(reply.status).toBe(200)
    expect(reply.body.equals(CONTENT)).toBe(true)
    expect(resolvePublicAsset).not.toHaveBeenCalled()
  })

  it('records the download', async () => {
    shipWithTheSite()

    await server.get(PLAN_URL)
    await insertDone

    expect(downloadRows).toHaveLength(1)
    expect(downloadRows[0]).toMatchObject({
      kind: 'document',
      targetId: PLAN.id,
      slug: PLAN.slug,
      bytesOut: CONTENT.length
    })
  })

  it('serves nothing that is not a listed document', async () => {
    // Everything "exists": only the list decides what may be downloaded.
    const path = join(dir, 'other.pdf')
    writeFileSync(path, CONTENT)
    vi.mocked(resolvePublicAsset).mockReturnValue(path)

    for (const slug of ['annual-report', 'strategicPlan', '1', '..%2F..%2Fetc%2Fpasswd']) {
      expect((await server.get(`/api/downloads/documents/${slug}`)).status).toBe(404)
    }
    expect(resolvePublicAsset).not.toHaveBeenCalled()
    expect(downloadRows).toEqual([])
  })

  it('answers 404 when the file is missing from the build', async () => {
    const reply = await server.get(PLAN_URL)

    expect(reply.status).toBe(404)
    expect(downloadRows).toEqual([])
  })
})
