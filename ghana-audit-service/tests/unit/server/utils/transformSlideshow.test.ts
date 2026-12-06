import { describe, it, expect } from 'vitest'
import fs from 'fs'
import path from 'path'
import {
  transformEventToSlide,
  transformGalleryToSlide,
  transformNewsToSlide,
  transformReportToSlide
} from '../../../../server/utils/transformSlideshow'
import { CAROUSEL_FALLBACK_SLIDE } from '../../../../server/utils/carousel'

const pagesDir = path.join(process.cwd(), 'pages')

const isDynamic = (name: string) => /^\[.+\]$/.test(name)

/** Whether a page under `dir` serves the remaining path segments. */
function servedBy(dir: string, segments: string[]): boolean {
  if (segments.length === 0) return fs.existsSync(path.join(dir, 'index.vue'))

  const [head, ...rest] = segments
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (entry.name !== head && !isDynamic(entry.name)) continue
      if (servedBy(path.join(dir, entry.name), rest)) return true
    } else if (rest.length === 0 && entry.name.endsWith('.vue')) {
      const name = entry.name.slice(0, -'.vue'.length)
      if (name === head || isDynamic(name)) return true
    }
  }
  return false
}

/** Whether the site has a page at `url` (the query string plays no part). */
function hasPage(url: string): boolean {
  return servedBy(pagesDir, url.split('?')[0].split('/').filter(Boolean))
}

const news = transformNewsToSlide({
  id: 4,
  slug: 'audit-service-opens-new-office',
  thumbnail: null,
  category: null,
  publishedAt: '2026-11-02T09:00:00Z',
  translations: { en: { title: 'Audit Service opens new office', excerpt: '<p>Opened.</p>' } }
})

const event = transformEventToSlide({
  id: '7',
  slug: 'annual-accountability-lecture',
  title: 'Annual Accountability Lecture',
  description: '<p>The lecture is held in Accra.</p>',
  startDate: '2026-12-18'
})

const photo = { id: '12', url: '/uploads/gallery/a.jpg', alt: 'Staff', uploadedAt: '2026-05-01' }
const gallery = transformGalleryToSlide(photo, '2026-thanksgiving-service')
const galleryWithoutAlbum = transformGalleryToSlide(photo)

const report = transformReportToSlide({
  id: 9,
  slug: 'report-on-public-accounts-2025',
  thumbnail: null,
  category: 'public-accounts',
  publishedAt: '2026-06-30T00:00:00Z',
  translations: { en: { title: 'Report on the Public Accounts 2025', summary: null } }
})

describe('carousel slide links', () => {
  it('links an event slide to its page under the Media Centre', () => {
    expect(event.linkUrl).toBe('/media/events/annual-accountability-lecture')
  })

  it('links a news slide to the article and a report slide to the report', () => {
    expect(news.linkUrl).toBe('/media/news/audit-service-opens-new-office')
    expect(report.linkUrl).toBe('/reports/report-on-public-accounts-2025')
  })

  // The gallery index reads no query string, so an album can only be opened
  // through its own page.
  it('links a gallery slide to the page of the album the photo is in', () => {
    expect(gallery.linkUrl).toBe('/media/gallery/2026-thanksgiving-service')
  })

  it('links a gallery slide to the gallery when no album is known', () => {
    expect(galleryWithoutAlbum.linkUrl).toBe('/media/gallery')
  })

  // A slide's button is the only way from the carousel to the item, so a link
  // that no page serves is a 404 on the home page's most prominent control.
  it.each([
    ['news', news.linkUrl],
    ['event', event.linkUrl],
    ['gallery', gallery.linkUrl],
    ['gallery (no album)', galleryWithoutAlbum.linkUrl],
    ['report', report.linkUrl],
    ['fallback', CAROUSEL_FALLBACK_SLIDE.linkUrl]
  ])('sends the %s slide to a page that exists', (_type, linkUrl) => {
    expect(hasPage(linkUrl), `no page serves ${linkUrl}`).toBe(true)
  })

  it('tells a missing page from a real one', () => {
    expect(hasPage('/events/annual-accountability-lecture')).toBe(false)
    expect(hasPage('/media/events')).toBe(true)
    expect(hasPage('/media/no-such-section/item')).toBe(false)
  })
})
