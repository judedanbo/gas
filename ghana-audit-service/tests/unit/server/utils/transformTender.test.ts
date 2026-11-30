import { describe, it, expect } from 'vitest'
import { transformTender, transformTenders } from '~/server/utils/transformTender'

function tender(overrides: Record<string, unknown> = {}) {
  return {
    id: 7,
    slug: 'supply-of-laptops',
    referenceNumber: 'GAS/GDS/2026/001',
    category: 'Goods',
    submissionDeadline: new Date('2027-01-15T10:00:00Z'),
    openingDate: new Date('2027-01-15T11:00:00Z'),
    documentUrl: '/uploads/publications/20261130-21f8adaa-10ad-43db-8726-702130d4314c.pdf',
    publishedAt: new Date('2026-11-30T09:00:00Z'),
    status: 'open' as const,
    createdAt: new Date('2026-11-30T09:00:00Z'),
    updatedAt: new Date('2026-11-30T09:00:00Z'),
    deletedAt: null,
    translations: {
      en: { title: 'Supply of Laptops', description: '<p>Supply and delivery of laptops.</p>' },
      ak: { title: 'Laptop a wɔde bɛma', description: '<p>Laptop.</p>' }
    },
    ...overrides
  }
}

describe('transformTender', () => {
  it('links the document through the download endpoint, never to the stored file', () => {
    const result = transformTender(tender())

    // /uploads/publications/*.pdf is refused by the rate-limit middleware.
    expect(result.documentUrl).toBe('/api/downloads/tenders/7')
    expect(JSON.stringify(result)).not.toContain('/uploads/')
  })

  it('does the same for a document kept on another site', () => {
    const result = transformTender(tender({ documentUrl: 'https://audit.gov.gh/tenders/x.pdf' }))

    expect(result.documentUrl).toBe('/api/downloads/tenders/7')
  })

  it.each([null, ''])('offers no link when the tender has no document (%j)', (documentUrl) => {
    expect(transformTender(tender({ documentUrl })).documentUrl).toBeUndefined()
  })

  it('shapes the rest of the tender for the public site', () => {
    expect(transformTender(tender(), 'ak')).toEqual({
      id: '7',
      title: 'Laptop a wɔde bɛma',
      slug: 'supply-of-laptops',
      referenceNumber: 'GAS/GDS/2026/001',
      description: '<p>Laptop.</p>',
      category: 'Goods',
      submissionDeadline: '2027-01-15T10:00:00.000Z',
      openingDate: '2027-01-15T11:00:00.000Z',
      documentUrl: '/api/downloads/tenders/7',
      publishedAt: '2026-11-30',
      status: 'open'
    })
  })

  it('shows a cancelled tender as closed and falls back to English text', () => {
    const [result] = transformTenders(
      [tender({ status: 'cancelled', translations: { en: { title: 'T', description: '' } } })],
      'ak'
    )

    expect(result).toMatchObject({ status: 'closed', title: 'T' })
  })
})
