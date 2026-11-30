import { describe, it, expect, vi, beforeEach } from 'vitest'
import { recordIncident } from '~/server/utils/analytics/recordIncident'
import { RATE_LIMITS } from '~/server/utils/rateLimiter'

// Real rate limiter on its in-process backend, so these check what a visitor
// would actually be allowed, not which helper the middleware calls.
vi.mock('~/server/utils/redis', () => ({ getRedis: vi.fn(() => null) }))
vi.mock('~/server/utils/analytics/recordIncident', () => ({ recordIncident: vi.fn() }))

const headers = new Map<string, string>()
const status = { code: 200 }
vi.stubGlobal('defineEventHandler', (handler: unknown) => handler)
vi.stubGlobal('setHeader', (_event: unknown, name: string, value: unknown) => {
  headers.set(name, String(value))
})
vi.stubGlobal('setResponseStatus', (_event: unknown, code: number) => {
  status.code = code
})

interface Refusal {
  statusCode: number
  message: string
  retryAfter?: number
}
type Middleware = (event: unknown) => Promise<Refusal | undefined>
const { default: rateLimit } = (await import('~/server/middleware/rateLimit')) as unknown as {
  default: Middleware
}

let visitor = 0
let ip = ''

function request(path: string) {
  headers.clear()
  status.code = 200
  return rateLimit({
    path,
    method: 'GET',
    context: {},
    node: { req: { headers: {}, socket: { remoteAddress: ip } } }
  })
}

const PER_MINUTE = RATE_LIMITS.download.limit

describe('rate limiting of single-file downloads', () => {
  beforeEach(() => {
    ip = `203.0.113.${++visitor}`
    vi.mocked(recordIncident).mockClear()
  })

  it.each([
    ['a tender document', '/api/downloads/tenders/7'],
    ['a tender document by slug', '/api/downloads/tenders/supply-of-laptops'],
    ['a site document', '/api/downloads/documents/gas-strategic-plan-2026-2030'],
    ['a publication', '/api/downloads/publications/12'],
    ['a report', '/api/downloads/reports/3']
  ])('applies the download limit, not the general API limit, to %s', async (_label, path) => {
    for (let i = 0; i < PER_MINUTE; i++) {
      expect(await request(path)).toBeUndefined()
      expect(headers.get('X-RateLimit-Limit')).toBe(String(PER_MINUTE))
    }

    const refused = await request(path)

    expect(status.code).toBe(429)
    expect(refused).toMatchObject({ statusCode: 429 })
    expect(refused!.message).toMatch(/download limit/i)
    expect(headers.get('Retry-After')).toBe(String(refused!.retryAfter))
    expect(recordIncident).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'rate_limit_download', routePath: path })
    )
  })

  it('draws tenders, site documents, publications and reports from one allowance', async () => {
    const paths = [
      '/api/downloads/tenders/7',
      '/api/downloads/documents/gas-strategic-plan-2026-2030',
      '/api/downloads/publications/12',
      '/api/downloads/reports/3',
      '/api/downloads/tenders/8'
    ]
    expect(paths).toHaveLength(PER_MINUTE)
    for (const path of paths) expect(await request(path)).toBeUndefined()

    expect((await request('/api/downloads/tenders/9'))?.statusCode).toBe(429)
    expect((await request('/api/downloads/reports/4'))?.statusCode).toBe(429)
  })

  it.each([
    '/uploads/publications/20261130-21f8adaa-10ad-43db-8726-702130d4314c.pdf',
    '/uploads/publications/gas-strategic-plan-2026-2030.pdf',
    '/uploads/reports/annual-report.PDF'
  ])('refuses a direct request for %s without spending any allowance', async (path) => {
    for (let i = 0; i < PER_MINUTE * 2; i++) {
      const refused = await request(path)

      expect(status.code).toBe(403)
      expect(refused).toMatchObject({ statusCode: 403 })
      expect(refused!.message).toMatch(/official download link/i)
    }

    // The visitor can still use the real link.
    expect(await request('/api/downloads/tenders/7')).toBeUndefined()
  })
})
