import { describe, it, expect, vi, beforeAll, afterAll, beforeEach, afterEach } from 'vitest'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { SQL } from 'drizzle-orm'
import { MySqlDialect } from 'drizzle-orm/mysql-core'
import type { ContainerClient } from '@azure/storage-blob'
import { getDatabase } from '~/server/database'
import { resolvePublicAsset } from '~/server/utils/publicFiles'
import { __resetBlobForTests, __setContainerClientForTests } from '~/server/utils/blobStorage'
import { fakeBlobContainer, serveDownloads } from '../../../../helpers/downloadServer'

// The real handler behind a real HTTP server. Only the database, the Blob
// container and the location of the public directory are replaced.
vi.mock('~/server/database', async () => ({
  getDatabase: vi.fn(),
  schema: await vi.importActual('~/server/database/schema')
}))
vi.mock('~/server/utils/publicFiles', () => ({ resolvePublicAsset: vi.fn() }))
vi.mock('~/server/utils/analytics/geoip', () => ({
  getGeoIp: vi.fn(() => ({ country: null, asn: null }))
}))
vi.mock('~/server/utils/logger', () => ({ logError: vi.fn(), logInfo: vi.fn(), logWarn: vi.fn() }))
vi.stubGlobal('useRuntimeConfig', () => ({ public: { siteUrl: 'https://test.audit.gov.gh' } }))

const { default: tenderDownload } = await import('~/server/api/downloads/tenders/[id].get')
const { logError } = await import('~/server/utils/logger')

interface TenderRow {
  id: number
  slug: string
  documentUrl: string | null
  deletedAt: Date | null
}

const DOCUMENT_URL = '/uploads/publications/20261130-21f8adaa-10ad-43db-8726-702130d4314c.pdf'
const DOCUMENT_KEY = DOCUMENT_URL.slice(1)
const DOCUMENT = Buffer.from('%PDF-1.7 tender document '.repeat(3000))

const OPEN: TenderRow = {
  id: 7,
  slug: 'supply-of-laptops',
  documentUrl: DOCUMENT_URL,
  deletedAt: null
}

let tenders: TenderRow[] = []
let downloadRows: Array<Record<string, unknown>> = []
let insertDone: Promise<void>
let resolveInsert: () => void

const dialect = new MySqlDialect()

/**
 * A tenders table that answers the handler's actual WHERE clause: the row is
 * looked up by whichever column the query names, and deleted tenders are only
 * left out if the query asks for that.
 */
function fakeDatabase() {
  return {
    select: () => ({
      from: () => ({
        where: (condition: SQL) => ({
          limit: async () => {
            const { sql, params } = dialect.sqlToQuery(condition)
            const column = /`(id|slug)` = \?/.exec(sql)?.[1] as 'id' | 'slug'
            const liveOnly = /`deleted_at` is null/.test(sql)
            return tenders
              .filter((row) => row[column] === params[0])
              .filter((row) => !liveOnly || row.deletedAt === null)
          }
        })
      })
    }),
    insert: () => ({
      values: async (values: Record<string, unknown>) => {
        downloadRows.push(values)
        resolveInsert()
      }
    })
  }
}

let server: Awaited<ReturnType<typeof serveDownloads>>
let dir: string

beforeAll(async () => {
  server = await serveDownloads('/api/downloads/tenders/:id', tenderDownload)
})

afterAll(async () => {
  await server.close()
})

beforeEach(() => {
  tenders = [OPEN]
  downloadRows = []
  insertDone = new Promise((resolve) => (resolveInsert = resolve))
  dir = mkdtempSync(join(tmpdir(), 'gas-tender-download-'))
  vi.mocked(getDatabase).mockReturnValue(fakeDatabase() as never)
  vi.mocked(resolvePublicAsset).mockReturnValue(null)
  __setContainerClientForTests(null)
})

afterEach(() => {
  __resetBlobForTests()
  rmSync(dir, { recursive: true, force: true })
})

function storeInBlob(blobs: Record<string, Buffer> = { [DOCUMENT_KEY]: DOCUMENT }) {
  const container = fakeBlobContainer(blobs)
  __setContainerClientForTests(container.client as unknown as ContainerClient)
  return container
}

function storeOnDisk(content: Buffer = DOCUMENT) {
  const path = join(dir, 'document.pdf')
  writeFileSync(path, content)
  vi.mocked(resolvePublicAsset).mockImplementation((url) => (url === DOCUMENT_URL ? path : null))
}

describe('GET /api/downloads/tenders/[id]', () => {
  it('sends the document an admin uploaded, from Blob storage, as a file to save', async () => {
    const blob = storeInBlob()

    const reply = await server.get('/api/downloads/tenders/7')

    expect(reply.status).toBe(200)
    expect(reply.body.equals(DOCUMENT)).toBe(true)
    expect(reply.headers['content-type']).toBe('application/pdf')
    expect(reply.headers['content-disposition']).toBe(
      'attachment; filename="supply-of-laptops.pdf"'
    )
    expect(Number(reply.headers['content-length'])).toBe(DOCUMENT.length)
    expect(reply.headers['cache-control']).toContain('no-store')
    // The key the upload wrote the file under (fileUpload.ts persistUpload).
    expect(blob.requested).toEqual([DOCUMENT_KEY])
  })

  it('reads the file from disk when Blob storage is not configured', async () => {
    storeOnDisk()

    const reply = await server.get('/api/downloads/tenders/7')

    expect(reply.status).toBe(200)
    expect(reply.body.equals(DOCUMENT)).toBe(true)
    expect(Number(reply.headers['content-length'])).toBe(DOCUMENT.length)
  })

  it('reads the file from disk when it was never copied to Blob storage', async () => {
    storeInBlob({})
    storeOnDisk()

    const reply = await server.get('/api/downloads/tenders/7')

    expect(reply.status).toBe(200)
    expect(reply.body.equals(DOCUMENT)).toBe(true)
  })

  it('answers a request that reuses the connection before the last download was closed', async () => {
    // What a proxy does: it has the whole file, so it sends the next
    // visitor's request down the same connection, while the server has yet to
    // see the end of the stream and end the first response.
    const container = fakeBlobContainer({ [DOCUMENT_KEY]: DOCUMENT }, { endDelayMs: 50 })
    __setContainerClientForTests(container.client as unknown as ContainerClient)

    const first = await server.get('/api/downloads/tenders/7')
    const second = await server.get('/api/downloads/tenders/7')

    expect(first.body.equals(DOCUMENT)).toBe(true)
    expect(second.status).toBe(200)
    expect(second.body.equals(DOCUMENT)).toBe(true)
  })

  it('finds the tender by slug as well as by id', async () => {
    storeInBlob()

    const reply = await server.get('/api/downloads/tenders/supply-of-laptops')

    expect(reply.status).toBe(200)
    expect(reply.body.equals(DOCUMENT)).toBe(true)
  })

  it('records the download against the tender', async () => {
    storeInBlob()

    await server.get('/api/downloads/tenders/7')
    await insertDone

    expect(downloadRows).toHaveLength(1)
    expect(downloadRows[0]).toMatchObject({
      kind: 'tender',
      targetId: 7,
      slug: 'supply-of-laptops',
      bytesOut: DOCUMENT.length,
      isPartial: false
    })
  })

  it('does not serve the document of a deleted tender', async () => {
    const blob = storeInBlob()
    tenders = [{ ...OPEN, deletedAt: new Date('2026-11-29T10:00:00Z') }]

    const byId = await server.get('/api/downloads/tenders/7')
    const bySlug = await server.get('/api/downloads/tenders/supply-of-laptops')

    expect(byId.status).toBe(404)
    expect(bySlug.status).toBe(404)
    expect(blob.requested).toEqual([])
    expect(downloadRows).toEqual([])
  })

  it('answers 404 for a tender that does not exist or has no document', async () => {
    const blob = storeInBlob()
    tenders = [{ ...OPEN, documentUrl: null }]

    expect((await server.get('/api/downloads/tenders/7')).status).toBe(404)
    expect((await server.get('/api/downloads/tenders/8')).status).toBe(404)
    expect((await server.get('/api/downloads/tenders/no-such-tender')).status).toBe(404)
    expect(blob.requested).toEqual([])
  })

  it('answers 404 when the file is in neither Blob storage nor on disk', async () => {
    storeInBlob({})

    const reply = await server.get('/api/downloads/tenders/7')

    expect(reply.status).toBe(404)
    expect(reply.headers.location).toBeUndefined()
    expect(downloadRows).toEqual([])
  })

  it('answers 404 when the stored address is a folder, not a file', async () => {
    tenders = [{ ...OPEN, documentUrl: '/uploads/publications/' }]
    vi.mocked(resolvePublicAsset).mockReturnValue(dir)

    const reply = await server.get('/api/downloads/tenders/7')

    expect(reply.status).toBe(404)
  })

  it('sends a Word document with its own type and extension', async () => {
    const url = '/uploads/publications/terms-of-reference.DOCX'
    tenders = [{ ...OPEN, documentUrl: url }]
    storeInBlob({ [url.slice(1)]: DOCUMENT })

    const reply = await server.get('/api/downloads/tenders/7')

    expect(reply.status).toBe(200)
    expect(reply.headers['content-type']).toBe(
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    )
    expect(reply.headers['content-disposition']).toBe(
      'attachment; filename="supply-of-laptops.docx"'
    )
  })

  it('never serves a stored file as a page the browser would render', async () => {
    const url = '/uploads/publications/notice.html'
    tenders = [{ ...OPEN, documentUrl: url }]
    storeInBlob({ [url.slice(1)]: Buffer.from('<script>alert(1)</script>') })

    const reply = await server.get('/api/downloads/tenders/7')

    expect(reply.status).toBe(200)
    expect(reply.headers['content-type']).toBe('application/octet-stream')
    expect(reply.headers['content-disposition']).toMatch(/^attachment; /)
  })

  it('redirects to a document kept on the Audit Service site', async () => {
    const url = 'https://audit.gov.gh/tenders/supply-of-laptops.pdf'
    tenders = [{ ...OPEN, documentUrl: url }]

    const reply = await server.get('/api/downloads/tenders/7')

    expect(reply.status).toBe(302)
    expect(reply.headers.location).toBe(url)
  })

  it('refuses to redirect to any other site', async () => {
    tenders = [{ ...OPEN, documentUrl: 'https://example.com/supply-of-laptops.pdf' }]

    const reply = await server.get('/api/downloads/tenders/7')

    expect(reply.status).toBe(404)
    expect(reply.headers.location).toBeUndefined()
  })

  it('answers 500, not 404, when Blob storage cannot be reached', async () => {
    const outage = Object.assign(new Error('ServerBusy'), { statusCode: 503 })
    const container = fakeBlobContainer({}, { failWith: outage })
    __setContainerClientForTests(container.client as unknown as ContainerClient)
    storeOnDisk()

    const reply = await server.get('/api/downloads/tenders/7')

    expect(reply.status).toBe(500)
    expect(reply.body.toString()).not.toContain('ServerBusy')
    expect(logError).toHaveBeenCalledWith('downloads:tender', outage)
    expect(downloadRows).toEqual([])
  })

  it('answers a generic 500 when the database cannot be read', async () => {
    vi.mocked(getDatabase).mockReturnValue({
      select: () => ({
        from: () => ({
          where: () => ({
            limit: async () => {
              throw new Error('connect ECONNREFUSED 10.0.4.12:3306')
            }
          })
        })
      })
    } as never)

    const reply = await server.get('/api/downloads/tenders/7')

    expect(reply.status).toBe(500)
    expect(reply.body.toString()).not.toContain('10.0.4.12')
  })
})
