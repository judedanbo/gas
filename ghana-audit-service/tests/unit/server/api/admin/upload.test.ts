import { describe, it, expect, vi, beforeAll } from 'vitest'
import { handleFileUpload } from '~/server/utils/fileUpload'
import { handleBackgroundPdfUpload } from '~/server/utils/pdfUploadHandler'

// Per CLAUDE.md: vi.mock factories must use `function` declarations (hoisted).
vi.mock('~/server/utils/adminHelpers', () => ({
  requirePermission: vi.fn()
}))

vi.mock('~/server/utils/fileUpload', () => ({
  uploadConfigs: {
    report: {},
    publication: {},
    document: {},
    image: {},
    thumbnail: {},
    popup: {}
  },
  getAllowedTypes: vi.fn(() => []),
  getMaxFileSize: vi.fn(() => 0),
  handleFileUpload: vi.fn(async (_event: unknown, type: string) => ({
    url: `/uploads/${type}s/x`,
    filename: 'x',
    originalName: 'x',
    size: 10,
    mimeType: 'image/png'
  }))
}))

vi.mock('~/server/utils/pdfUploadHandler', () => ({
  handleBackgroundPdfUpload: vi.fn(async (_event: unknown, kind: string) => ({
    success: true,
    jobId: 'job-1',
    url: `/stored/${kind}.pdf`
  }))
}))

vi.mock('~/server/utils/auditLogger', () => ({
  logAuditAction: vi.fn(async () => undefined)
}))

vi.mock('~/server/utils/errors', () => ({
  internalError: vi.fn((_scope: string, error: unknown) => error)
}))

vi.stubGlobal('defineEventHandler', (h: unknown) => h)
vi.stubGlobal('getQuery', (event: { query: Record<string, unknown> }) => event.query)
vi.stubGlobal('createError', (input: object) => Object.assign(new Error('h3'), input))

type Handler = (event: { query: Record<string, unknown> }) => Promise<Record<string, unknown>>

let handler: Handler

beforeAll(async () => {
  handler = (await import('~/server/api/admin/upload/index.post')).default as unknown as Handler
})

describe('POST /api/admin/upload', () => {
  // The synchronous path stores a file exactly as sent. Report and publication
  // PDFs may be 200 MB, so they must never take it: whatever door they come in
  // by, they go to the pipeline that optimizes them.
  it.each(['report', 'publication'] as const)(
    'sends a %s PDF to the background pipeline instead of storing it as sent',
    async (type) => {
      const res = await handler({ query: { type } })

      expect(handleBackgroundPdfUpload).toHaveBeenCalledWith(expect.anything(), type)
      expect(handleFileUpload).not.toHaveBeenCalled()
      expect(res).toMatchObject({ jobId: 'job-1', url: `/stored/${type}.pdf` })
    }
  )

  it.each(['image', 'thumbnail', 'popup', 'document'] as const)(
    'stores a %s upload directly',
    async (type) => {
      const res = await handler({ query: { type } })

      expect(handleFileUpload).toHaveBeenCalledWith(expect.anything(), type)
      expect(handleBackgroundPdfUpload).not.toHaveBeenCalled()
      expect(res).toMatchObject({ success: true, url: `/uploads/${type}s/x` })
    }
  )

  it('rejects an unknown upload type', async () => {
    await expect(handler({ query: { type: 'video' } })).rejects.toMatchObject({ statusCode: 400 })
    expect(handleFileUpload).not.toHaveBeenCalled()
    expect(handleBackgroundPdfUpload).not.toHaveBeenCalled()
  })
})
