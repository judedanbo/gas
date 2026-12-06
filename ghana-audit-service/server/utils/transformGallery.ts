import type { GalleryImage, GalleryAlbumPublic } from '~/types'
import { cleanPhotoDescription } from '~/utils/galleryPhotos'

type SupportedLocale = 'en' | 'ak'

interface DbGalleryImage {
  id: number
  url: string
  category: string | null
  albumId: number | null
  uploadedAt: Date | string
}

interface GalleryImageWithTranslations extends DbGalleryImage {
  translations: Record<string, { alt: string; caption: string | null }>
  albumTitle?: string
}

interface DbGalleryAlbum {
  id: number
  slug: string
  coverImageId: number | null
  publishedAt: Date | string
  isPublished: boolean
  createdBy: number | null
  createdAt: Date | string
  updatedAt: Date | string
  deletedAt: Date | string | null
}

interface AlbumTranslationRow {
  title: string
  description: string | null
}

function formatDate(date: Date | string | null): string {
  if (!date) return ''
  const d = date instanceof Date ? date : new Date(date)
  return d.toISOString().split('T')[0]
}

function formatDateTime(date: Date | string | null): string {
  if (!date) return ''
  const d = date instanceof Date ? date : new Date(date)
  return d.toISOString()
}

/**
 * A picture for the public site. Its only text is the description an admin
 * may have given it (the `caption` column), Akan falling back to English.
 *
 * The stored `alt` is deliberately not passed on: the bulk uploader filled it
 * with the file name, so it is not something to show or read out. `alt` here
 * is the description, or the album's title when there is none.
 */
export function transformGalleryImage(
  image: GalleryImageWithTranslations,
  locale: SupportedLocale = 'en'
): GalleryImage {
  const description =
    cleanPhotoDescription(image.translations[locale]?.caption) ??
    cleanPhotoDescription(image.translations.en?.caption)

  return {
    id: String(image.id),
    url: image.url,
    alt: description || image.albumTitle || '',
    description: description || undefined,
    category: image.albumTitle || image.category || undefined,
    uploadedAt: formatDate(image.uploadedAt)
  }
}

export function transformGalleryImages(
  images: GalleryImageWithTranslations[],
  locale: SupportedLocale = 'en'
): GalleryImage[] {
  return images.map((image) => transformGalleryImage(image, locale))
}

interface AlbumPublicInput {
  id: number
  slug: string
  publishedAt: Date | string
  translations: Record<string, { title: string; description: string | null }>
  imageCount: number
  previewImages: string[]
}

export function transformGalleryAlbumPublic(
  album: AlbumPublicInput,
  locale: SupportedLocale = 'en'
): GalleryAlbumPublic {
  const t = album.translations[locale] || album.translations.en || { title: '', description: null }
  return {
    id: String(album.id),
    slug: album.slug,
    title: t.title,
    description: t.description || undefined,
    imageCount: album.imageCount,
    publishedAt: formatDate(album.publishedAt),
    previewImages: album.previewImages
  }
}

/**
 * Transform a gallery album (admin DTO) — embeds preview image URLs and
 * a per-album count so the album card can render without an extra fetch.
 */
export function transformGalleryAlbum(
  album: DbGalleryAlbum,
  translations: Record<string, AlbumTranslationRow>,
  previewImages: string[],
  imageCount: number
) {
  return {
    id: album.id,
    slug: album.slug,
    coverImageId: album.coverImageId,
    publishedAt: formatDateTime(album.publishedAt),
    isPublished: Boolean(album.isPublished),
    imageCount,
    previewImages,
    createdBy: album.createdBy,
    createdAt: formatDateTime(album.createdAt),
    updatedAt: formatDateTime(album.updatedAt),
    deletedAt: album.deletedAt ? formatDateTime(album.deletedAt) : null,
    translations
  }
}
