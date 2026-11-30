import { describe, it, expect } from 'vitest'
import {
  transformPastAuditorGeneral,
  transformPastAuditorsGeneral
} from '../../../../server/utils/transformPastAuditorsGeneral'
import { pastEntryFromServing } from '../../../../server/utils/servingAuditorGeneral'
import {
  auditorGeneralHandoverSchema,
  auditorGeneralMessageSchema,
  pastAGSchema
} from '../../../../server/utils/validation'

const entry = {
  id: 1,
  tenureStart: '2016',
  tenureEnd: '2020',
  photo: '/images/ags/daniel_yaw_domelevo.jpg',
  translations: {
    en: { name: 'Daniel Yaw Domelevo', description: 'English description' }
  }
}

describe('transformPastAuditorGeneral', () => {
  it('returns the public shape', () => {
    expect(transformPastAuditorGeneral(entry, 'en')).toEqual({
      id: 1,
      name: 'Daniel Yaw Domelevo',
      tenureStart: '2016',
      tenureEnd: '2020',
      photo: '/images/ags/daniel_yaw_domelevo.jpg',
      description: 'English description'
    })
  })

  it('omits the photo and description when there are none', () => {
    const result = transformPastAuditorGeneral(
      { ...entry, photo: null, translations: { en: { name: 'R. F. Pinder', description: null } } },
      'en'
    )
    expect(result).toEqual({ id: 1, name: 'R. F. Pinder', tenureStart: '2016', tenureEnd: '2020' })
    expect(result).not.toHaveProperty('photo', expect.anything())
  })

  it('uses the Akan text when it exists', () => {
    const result = transformPastAuditorGeneral(
      {
        ...entry,
        translations: { ...entry.translations, ak: { name: 'Akan name', description: 'Akan text' } }
      },
      'ak'
    )
    expect(result?.name).toBe('Akan name')
    expect(result?.description).toBe('Akan text')
  })

  it('falls back to English field by field', () => {
    // No Akan row at all
    expect(transformPastAuditorGeneral(entry, 'ak')?.description).toBe('English description')

    // An Akan row with a name but no description keeps the English description
    const result = transformPastAuditorGeneral(
      {
        ...entry,
        translations: { ...entry.translations, ak: { name: 'Akan name', description: null } }
      },
      'ak'
    )
    expect(result?.name).toBe('Akan name')
    expect(result?.description).toBe('English description')
  })

  it('returns null without an English translation', () => {
    expect(transformPastAuditorGeneral({ ...entry, translations: {} }, 'en')).toBeNull()
  })
})

describe('transformPastAuditorsGeneral', () => {
  it('keeps the order it was given and drops entries without English text', () => {
    const result = transformPastAuditorsGeneral(
      [
        entry,
        { ...entry, id: 2, translations: {} },
        { ...entry, id: 3, translations: { en: { name: 'Edward Dua Agyeman', description: null } } }
      ],
      'en'
    )
    expect(result.map((r) => r.id)).toEqual([1, 3])
  })
})

describe('pastEntryFromServing', () => {
  const serving = {
    photo: '/images/ags/johnson_akuamoah_asiedu.jpg',
    translations: { en: { name: 'Johnson Akuamoah Asiedu' } } as Record<string, { name: string }>
  }
  const input = { tenureStart: '2021', tenureEnd: '2026', description: 'Served five years.' }

  it("carries the holder's stored name and photo into the past entry", () => {
    expect(pastEntryFromServing(serving, input)).toEqual({
      tenureStart: '2021',
      tenureEnd: '2026',
      photo: '/images/ags/johnson_akuamoah_asiedu.jpg',
      translations: {
        en: { name: 'Johnson Akuamoah Asiedu', description: 'Served five years.' }
      }
    })
  })

  it('carries an Akan name over only when it differs from the English one', () => {
    const same = pastEntryFromServing(
      { ...serving, translations: { ...serving.translations, ak: serving.translations.en } },
      input
    )
    expect(same.translations.ak).toBeUndefined()

    const different = pastEntryFromServing(
      { ...serving, translations: { ...serving.translations, ak: { name: 'Akan name' } } },
      input
    )
    expect(different.translations.ak).toEqual({ name: 'Akan name' })
  })

  it('works without a photo or description', () => {
    const result = pastEntryFromServing(
      { ...serving, photo: null },
      { tenureStart: '2021', tenureEnd: '2026' }
    )
    expect(result.photo).toBeNull()
    expect(result.translations.en.description).toBeUndefined()
  })
})

describe('pastAGSchema', () => {
  const valid = {
    tenureStart: '2016',
    tenureEnd: '2020',
    photo: null,
    translations: { en: { name: 'Daniel Yaw Domelevo', description: null } }
  }

  function errorPaths(body: unknown): string[] {
    const result = pastAGSchema.safeParse(body)
    return result.success ? [] : result.error.issues.map((issue) => issue.path.join('.'))
  }

  it('accepts a complete entry', () => {
    expect(pastAGSchema.safeParse(valid).success).toBe(true)
  })

  it('requires four-digit years', () => {
    expect(errorPaths({ ...valid, tenureStart: '16' })).toEqual(['tenureStart'])
    expect(errorPaths({ ...valid, tenureEnd: 'Present' })).toEqual(['tenureEnd'])
    expect(errorPaths({ ...valid, tenureEnd: '' })).toEqual(['tenureEnd'])
  })

  it('rejects an end year before the start year, on the end year', () => {
    expect(errorPaths({ ...valid, tenureStart: '2020', tenureEnd: '2016' })).toEqual(['tenureEnd'])
  })

  it('reports a bad year once, without a range error on top', () => {
    expect(errorPaths({ ...valid, tenureStart: '20', tenureEnd: '2016' })).toEqual(['tenureStart'])
  })

  it('requires an English name', () => {
    expect(
      errorPaths({ ...valid, translations: { en: { name: '   ', description: null } } })
    ).toEqual(['translations.en.name'])
  })

  it('drops an Akan translation that was left completely empty', () => {
    const result = pastAGSchema.safeParse({
      ...valid,
      translations: { ...valid.translations, ak: { name: '', description: null } }
    })
    expect(result.success && result.data.translations.ak).toBeUndefined()
  })

  it('accepts an Akan description without an Akan name', () => {
    const result = pastAGSchema.safeParse({
      ...valid,
      translations: { ...valid.translations, ak: { name: '', description: 'Akan text' } }
    })
    expect(result.success).toBe(true)
    expect(result.success && result.data.translations.ak?.description).toBe('Akan text')
  })
})

describe('auditorGeneralHandoverSchema', () => {
  it('defaults to hiding the management-team profile', () => {
    const result = auditorGeneralHandoverSchema.safeParse({
      tenureStart: '2021',
      tenureEnd: '2026'
    })
    expect(result.success && result.data.hideManagementProfile).toBe(true)
  })

  it('applies the same year rules as a past entry', () => {
    expect(
      auditorGeneralHandoverSchema.safeParse({ tenureStart: '2021', tenureEnd: '2019' }).success
    ).toBe(false)
    expect(
      auditorGeneralHandoverSchema.safeParse({ tenureStart: '', tenureEnd: '2026' }).success
    ).toBe(false)
  })
})

describe('auditorGeneralMessageSchema tenureStart', () => {
  const base = {
    photo: null,
    isActive: true,
    translations: {
      en: { name: 'Name', title: 'Title', excerpt: 'Excerpt', fullMessage: '<p>Message</p>' }
    }
  }

  it('is optional: missing, null and empty are all accepted', () => {
    expect(auditorGeneralMessageSchema.safeParse(base).success).toBe(true)
    expect(auditorGeneralMessageSchema.safeParse({ ...base, tenureStart: null }).success).toBe(true)
    expect(auditorGeneralMessageSchema.safeParse({ ...base, tenureStart: '' }).success).toBe(true)
  })

  it('must be a four-digit year when given', () => {
    expect(auditorGeneralMessageSchema.safeParse({ ...base, tenureStart: '2021' }).success).toBe(
      true
    )
    expect(auditorGeneralMessageSchema.safeParse({ ...base, tenureStart: '21' }).success).toBe(
      false
    )
  })
})
