import { describe, it, expect } from 'vitest'
import { transformGalleryImage, transformGalleryImages } from '~/server/utils/transformGallery'

type ImageTranslations = Record<string, { alt: string; caption: string | null }>

function image(translations: ImageTranslations, overrides: Record<string, unknown> = {}) {
  return {
    id: 12,
    url: '/uploads/images/20261201-3f6c.jpg',
    category: null,
    albumId: 4,
    uploadedAt: new Date('2026-12-01T10:30:00Z'),
    translations,
    albumTitle: '2026 Thanksgiving Service',
    ...overrides
  }
}

// What the bulk uploader used to store as alt text for a file named
// IMG-20240312-WA0012.jpg.
const FILE_NAME_ALT = 'IMG 20240312 WA0012'

describe('transformGalleryImage', () => {
  it("returns the admin's description of the picture", () => {
    const result = transformGalleryImage(
      image({ en: { alt: FILE_NAME_ALT, caption: 'The choir leading the opening hymn' } })
    )

    expect(result.description).toBe('The choir leading the opening hymn')
    expect(result.alt).toBe('The choir leading the opening hymn')
  })

  it('has no description when the admin gave none', () => {
    for (const caption of [null, '', '   ']) {
      const result = transformGalleryImage(image({ en: { alt: FILE_NAME_ALT, caption } }))
      expect(result.description).toBeUndefined()
    }
    expect(transformGalleryImage(image({})).description).toBeUndefined()
  })

  it('never passes on the stored alt text, which holds file names', () => {
    const result = transformGalleryImage(image({ en: { alt: FILE_NAME_ALT, caption: null } }))

    expect(JSON.stringify(result)).not.toContain(FILE_NAME_ALT)
    // The text alternative is the album's title instead.
    expect(result.alt).toBe('2026 Thanksgiving Service')
  })

  it('has an empty alt for an undescribed picture outside any album', () => {
    const result = transformGalleryImage(
      image({ en: { alt: FILE_NAME_ALT, caption: null } }, { albumId: null, albumTitle: undefined })
    )
    expect(result.alt).toBe('')
  })

  it('uses the Akan description in Akan, and the English one where Akan has none', () => {
    const both = image({
      en: { alt: '', caption: 'Staff at the service' },
      ak: { alt: '', caption: 'Adwumayɛfo wɔ asɔre no ase' }
    })
    expect(transformGalleryImage(both, 'ak').description).toBe('Adwumayɛfo wɔ asɔre no ase')
    expect(transformGalleryImage(both, 'en').description).toBe('Staff at the service')

    // An Akan row with no text of its own must not hide the English description.
    const akanEmpty = image({
      en: { alt: '', caption: 'Staff at the service' },
      ak: { alt: FILE_NAME_ALT, caption: null }
    })
    expect(transformGalleryImage(akanEmpty, 'ak').description).toBe('Staff at the service')
  })

  it('keeps the rest of the picture as it was', () => {
    const result = transformGalleryImage(image({}))

    expect(result).toEqual({
      id: '12',
      url: '/uploads/images/20261201-3f6c.jpg',
      alt: '2026 Thanksgiving Service',
      description: undefined,
      category: '2026 Thanksgiving Service',
      uploadedAt: '2026-12-01'
    })
  })
})

describe('transformGalleryImages', () => {
  it('transforms every picture in order', () => {
    const results = transformGalleryImages([
      image({ en: { alt: '', caption: 'First' } }, { id: 1 }),
      image({}, { id: 2 })
    ])

    expect(results.map((r) => [r.id, r.description])).toEqual([
      ['1', 'First'],
      ['2', undefined]
    ])
  })
})
