import { describe, expect, it } from 'vitest'
import { BLOCKED_DIRECT_PATHS, DOWNLOAD_ONLY_UPLOAD_DIRS } from '~/server/utils/staticAssets'

describe('BLOCKED_DIRECT_PATHS', () => {
  it.each([
    '/uploads/publications/gas-strategic-plan-2026-2030.pdf',
    '/uploads/publications/20260113-f3e7d31b-8268-4ec6-a803-805b572d4dae.pdf',
    '/uploads/publications/SCAN.PDF',
    '/uploads/reports/annual-report.pdf',
    '/uploads/reports/2025/annual-report.pdf'
  ])('refuses %s', (path) => {
    expect(BLOCKED_DIRECT_PATHS.test(path)).toBe(true)
  })

  it.each([
    '/uploads/images/photo.jpeg',
    '/uploads/thumbnails/cover.png',
    // Not a PDF, and not a folder of downloads.
    '/uploads/publications/cover.png',
    '/uploads/images/scan.pdf',
    '/publications/strategic-plan',
    '/api/downloads/publications/12',
    '/ak/uploads/publications/bulletin.pdf'
  ])('lets %s through', (path) => {
    expect(BLOCKED_DIRECT_PATHS.test(path)).toBe(false)
  })

  it('covers the PDFs of every download-only folder', () => {
    for (const dir of DOWNLOAD_ONLY_UPLOAD_DIRS) {
      expect(BLOCKED_DIRECT_PATHS.test(`/uploads/${dir}/file.pdf`)).toBe(true)
    }
  })
})
