import { describe, it, expect } from 'vitest'
import {
  PHOTO_DESCRIPTION_MAX_LENGTH,
  cleanPhotoDescription,
  photoCaption,
  photoTextToStore
} from '~/utils/galleryPhotos'
import { galleryImageTranslations } from '~/server/database/schema/media'

describe('cleanPhotoDescription', () => {
  it('trims a description', () => {
    expect(cleanPhotoDescription('  The Auditor-General at the forum \n')).toBe(
      'The Auditor-General at the forum'
    )
  })

  it('treats empty, blank and missing as no description', () => {
    expect(cleanPhotoDescription('')).toBeNull()
    expect(cleanPhotoDescription('   \n ')).toBeNull()
    expect(cleanPhotoDescription(null)).toBeNull()
    expect(cleanPhotoDescription(undefined)).toBeNull()
    expect(cleanPhotoDescription(42)).toBeNull()
  })
})

describe('photoCaption', () => {
  it("is the picture's own description when it has one", () => {
    expect(photoCaption('Staff receiving awards', 'Photos from the 2026 awards night')).toBe(
      'Staff receiving awards'
    )
  })

  it("is the album's description when the picture has none", () => {
    expect(photoCaption(undefined, 'Photos from the 2026 awards night')).toBe(
      'Photos from the 2026 awards night'
    )
    expect(photoCaption('   ', 'Photos from the 2026 awards night')).toBe(
      'Photos from the 2026 awards night'
    )
  })

  it('is empty when neither is described', () => {
    expect(photoCaption(undefined, undefined)).toBe('')
    expect(photoCaption(null, '')).toBe('')
  })
})

describe('photoTextToStore', () => {
  it('stores nothing for a new picture that was given no text', () => {
    expect(photoTextToStore(undefined)).toBeNull()
    expect(photoTextToStore({})).toBeNull()
    expect(photoTextToStore({ caption: '   ' })).toBeNull()
    expect(photoTextToStore({ alt: '', caption: null })).toBeNull()
  })

  it('stores a description on its own, trimmed', () => {
    expect(photoTextToStore({ caption: ' Staff at the forum ' })).toEqual({
      alt: '',
      caption: 'Staff at the forum'
    })
  })

  it('changes the description of a stored row and leaves its alt alone', () => {
    expect(photoTextToStore({ caption: 'New text' }, { alt: 'IMG 0042' })).toEqual({
      alt: 'IMG 0042',
      caption: 'New text'
    })
  })

  it('removes the description when it is emptied', () => {
    expect(photoTextToStore({ caption: '' }, { alt: 'IMG 0042' })).toEqual({
      alt: 'IMG 0042',
      caption: null
    })
  })

  it('removes the description of a language that arrives with no text at all', () => {
    // The API drops an Akan tab left empty, so the handler sees `undefined`.
    expect(photoTextToStore(undefined, { alt: '' })).toEqual({ alt: '', caption: null })
  })

  it('still takes an alt from a page loaded before it stopped being asked for', () => {
    expect(photoTextToStore({ alt: 'Typed alt', caption: null })).toEqual({
      alt: 'Typed alt',
      caption: null
    })
    expect(photoTextToStore({ alt: 'Typed alt' }, { alt: 'Old' })?.alt).toBe('Typed alt')
  })

  it('never returns a NULL alt, which the column refuses', () => {
    expect(photoTextToStore({ alt: null, caption: 'Text' }, { alt: null })?.alt).toBe('')
  })
})

describe('the description column', () => {
  it('is optional, and as long as the limit the forms and the API enforce', () => {
    const column = galleryImageTranslations.caption
    expect(column.notNull).toBe(false)
    expect((column as unknown as { length: number }).length).toBe(PHOTO_DESCRIPTION_MAX_LENGTH)
  })
})
