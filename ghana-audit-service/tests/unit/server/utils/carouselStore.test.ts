import { describe, it, expect, vi, beforeEach } from 'vitest'
import { getTableColumns, type Table } from 'drizzle-orm'

import { resolveCarousel } from '~/server/utils/carouselStore'
import type { CarouselConfig } from '~/server/utils/carousel'
import * as schema from '~/server/database/schema'

// The real store on the real Drizzle query builder; only the MySQL driver is
// replaced. It records every statement and answers with the rows of the table
// the statement reads — it applies no WHERE, so the conditions are asserted on
// the statement itself.
const mocks = vi.hoisted(() => ({
  queries: [] as Array<{ sql: string; params: unknown[] }>,
  tables: {} as Record<string, unknown[][]>
}))

vi.mock('~/server/database', async () => {
  const { drizzle } = await import('drizzle-orm/mysql-proxy')
  const db = drizzle(async (sql, params) => {
    mocks.queries.push({ sql, params })
    const table = /from `(\w+)`/.exec(sql)?.[1] ?? ''
    return { rows: mocks.tables[table] ?? [] }
  })
  return {
    getDatabase: () => db,
    getPool: vi.fn(),
    schema: await vi.importActual('~/server/database/schema')
  }
})

/** A row as the driver sends it: the table's columns, in order. */
function driverRow(table: Table, values: Record<string, unknown>): unknown[] {
  return Object.keys(getTableColumns(table)).map((column) => values[column] ?? null)
}

const ALBUM_ID = 3

/** No automatic slides, one album with one chosen photo. */
const config: CarouselConfig = {
  settings: { newsCount: 0, eventsCount: 0, reportsCount: 0 },
  items: [
    {
      type: 'gallery',
      refId: ALBUM_ID,
      mode: 'pinned',
      pinnedUntil: null,
      imageCount: 1,
      imageIds: [11]
    }
  ]
}

beforeEach(() => {
  mocks.queries = []
  mocks.tables = {
    gallery_albums: [
      driverRow(schema.galleryAlbums, {
        id: ALBUM_ID,
        slug: 'audit-week-2026',
        publishedAt: '2026-05-01 00:00:00',
        isPublished: 1
      })
    ],
    gallery_album_translations: [
      driverRow(schema.galleryAlbumTranslations, {
        id: 1,
        albumId: ALBUM_ID,
        locale: 'en',
        title: 'Audit Week 2026'
      })
    ],
    gallery_images: [
      driverRow(schema.galleryImages, {
        id: 11,
        url: '/uploads/gallery/audit-week-1.jpg',
        albumId: ALBUM_ID,
        uploadedAt: '2026-05-02 09:30:00'
      })
    ]
  }
})

describe('carouselStore gallery slides', () => {
  it("links a photo's slide to the page of its album", async () => {
    const slides = await resolveCarousel(config, 'en')

    expect(slides).toHaveLength(1)
    expect(slides[0]).toMatchObject({ type: 'gallery', refId: ALBUM_ID, source: 'pinned' })
    // The title and the slug differ, so a link built from the title would show.
    expect(slides[0].slide).toMatchObject({
      id: 'gallery-11',
      title: 'Audit Week 2026',
      image: '/uploads/gallery/audit-week-1.jpg',
      linkUrl: '/media/gallery/audit-week-2026'
    })
  })

  // /api/gallery/albums/:slug — what the album page loads — answers 404 for an
  // album that is unpublished or deleted, so a slide may only come from one
  // that is neither.
  it('takes photos only from a published album that is not deleted', async () => {
    await resolveCarousel(config, 'en')

    const albumQuery = mocks.queries.find((q) => q.sql.includes('from `gallery_albums`'))
    expect(albumQuery?.sql).toContain('`gallery_albums`.`id` = ?')
    expect(albumQuery?.sql).toContain('`gallery_albums`.`is_published` = ?')
    expect(albumQuery?.sql).toContain('`gallery_albums`.`deleted_at` is null')
    expect(albumQuery?.params).toEqual([ALBUM_ID, true, 1])
  })

  it('shows no slide for an album that is not there', async () => {
    mocks.tables.gallery_albums = []

    expect(await resolveCarousel(config, 'en')).toEqual([])
  })
})
