import { describe, it, expect } from 'vitest'
import { galleryBulkImageSchema, galleryImageSchema } from '~/server/utils/validation'
import { PHOTO_DESCRIPTION_MAX_LENGTH } from '~/utils/galleryPhotos'

// A gallery picture has one piece of text, its description (`caption`), and it
// is optional. Nothing else about the picture's text is required either.

const picture = { url: '/uploads/images/20261201-3f6c.jpg', albumId: 4 }

describe('galleryImageSchema', () => {
  it('accepts a picture with no description', () => {
    for (const en of [{}, { caption: null }, { caption: '' }]) {
      const result = galleryImageSchema.safeParse({ ...picture, translations: { en } })
      expect(result.success, JSON.stringify(en)).toBe(true)
    }
  })

  it('accepts a description without any alt text', () => {
    const result = galleryImageSchema.safeParse({
      ...picture,
      translations: { en: { caption: 'The choir leading the opening hymn' } }
    })

    expect(result.success).toBe(true)
    expect(result.data?.translations.en).toEqual({ caption: 'The choir leading the opening hymn' })
  })

  it('accepts an Akan description, and drops an Akan tab left empty', () => {
    const filled = galleryImageSchema.parse({
      ...picture,
      translations: { en: { caption: 'Staff' }, ak: { caption: 'Adwumayɛfo' } }
    })
    expect(filled.translations.ak).toEqual({ caption: 'Adwumayɛfo' })

    const emptied = galleryImageSchema.parse({
      ...picture,
      translations: { en: { caption: 'Staff' }, ak: { caption: '' } }
    })
    expect(emptied.translations.ak).toBeUndefined()
  })

  it('accepts an Akan description when English has none', () => {
    const result = galleryImageSchema.safeParse({
      ...picture,
      translations: { en: { caption: null }, ak: { caption: 'Adwumayɛfo' } }
    })
    expect(result.success).toBe(true)
  })

  it('refuses a description longer than the column', () => {
    const atLimit = 'a'.repeat(PHOTO_DESCRIPTION_MAX_LENGTH)

    expect(
      galleryImageSchema.safeParse({ ...picture, translations: { en: { caption: atLimit } } })
        .success
    ).toBe(true)
    expect(
      galleryImageSchema.safeParse({
        ...picture,
        translations: { en: { caption: `${atLimit}a` } }
      }).success
    ).toBe(false)
  })

  it('still accepts the alt text an older page sends', () => {
    const result = galleryImageSchema.safeParse({
      ...picture,
      translations: { en: { alt: 'IMG 0042', caption: null } }
    })
    expect(result.success).toBe(true)
  })
})

describe('galleryBulkImageSchema', () => {
  it('accepts pictures with and without a description, and none with alt text', () => {
    const result = galleryBulkImageSchema.safeParse({
      albumId: 4,
      images: [
        { url: '/uploads/images/a.jpg', translations: { en: { caption: null } } },
        { url: '/uploads/images/b.jpg', translations: { en: { caption: 'Staff at the forum' } } }
      ]
    })
    expect(result.success).toBe(true)
  })

  it('refuses a description longer than the column', () => {
    const result = galleryBulkImageSchema.safeParse({
      albumId: null,
      images: [
        {
          url: '/uploads/images/a.jpg',
          translations: { en: { caption: 'a'.repeat(PHOTO_DESCRIPTION_MAX_LENGTH + 1) } }
        }
      ]
    })
    expect(result.success).toBe(false)
  })
})
