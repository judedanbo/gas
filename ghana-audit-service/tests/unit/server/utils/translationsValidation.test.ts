import { describe, it, expect } from 'vitest'
import type { ZodError } from 'zod'
import {
  auditorGeneralMessageSchema,
  collectZodErrors,
  eventSchema,
  newsArticleSchema,
  pastAGSchema,
  vacancySchema
} from '../../../../server/utils/validation'

// The Akan tab of an admin form is optional, but its row is written on its own
// and shown instead of the English one, and its NOT NULL columns can't be
// left empty. A half-filled Akan tab used to reach the database with those
// columns undefined and come back as a 500.

const AKAN_REQUIRED = 'Required when the Akan version is filled in'

function errorsOf(result: { error?: ZodError }): Record<string, string> {
  return result.error ? collectZodErrors(result.error) : {}
}

const event = { slug: 'annual-forum', startDate: '2026-12-10T09:00' }

const vacancy = {
  slug: 'auditor',
  location: 'Accra',
  type: 'full-time',
  deadline: '2026-12-31',
  publishedAt: '2026-12-01',
  translations: { en: { title: 'Auditor' } }
}

describe('translations — optional fields', () => {
  it('accepts an English version whose optional fields are left blank', () => {
    const result = eventSchema.safeParse({
      ...event,
      translations: { en: { title: 'Annual forum', description: '', location: '' } }
    })
    expect(result.success).toBe(true)
  })
})

describe('translations — Akan version', () => {
  it('drops an Akan tab that was left empty', () => {
    const result = eventSchema.safeParse({
      ...event,
      translations: {
        en: { title: 'Annual forum' },
        ak: { title: '', description: '', location: null }
      }
    })
    expect(result.success && result.data.translations.ak).toBeUndefined()
  })

  it('accepts a complete Akan version', () => {
    const result = eventSchema.safeParse({
      ...event,
      translations: { en: { title: 'Annual forum' }, ak: { title: 'Afe nhyiamu' } }
    })
    expect(result.success && result.data.translations.ak).toEqual({ title: 'Afe nhyiamu' })
  })

  it('asks for the required Akan fields once anything is entered in Akan', () => {
    const eventResult = eventSchema.safeParse({
      ...event,
      translations: { en: { title: 'Annual forum' }, ak: { title: '', location: 'Kumase' } }
    })
    expect(errorsOf(eventResult)).toEqual({ 'translations.ak.title': AKAN_REQUIRED })

    const newsResult = newsArticleSchema.safeParse({
      slug: 'news',
      publishedAt: '2026-12-01',
      translations: {
        en: { title: 'T', excerpt: 'E', content: '<p>C</p>' },
        ak: { title: 'Akan title' }
      }
    })
    expect(Object.keys(errorsOf(newsResult)).sort()).toEqual([
      'translations.ak.content',
      'translations.ak.excerpt'
    ])
  })

  it('applies to nested translations too (vacancy requirements)', () => {
    const blankRequirement = vacancySchema.safeParse({
      ...vacancy,
      requirements: [{ translations: { en: { description: 'Degree' }, ak: { description: '' } } }]
    })
    expect(blankRequirement.success).toBe(true)

    const akanWithoutTitle = vacancySchema.safeParse({
      ...vacancy,
      translations: { en: { title: 'Auditor' }, ak: { description: '<p>Akan</p>' } }
    })
    expect(errorsOf(akanWithoutTitle)).toEqual({ 'translations.ak.title': AKAN_REQUIRED })
  })

  it('lets past Auditors-General leave the Akan name to borrow the English one', () => {
    const result = pastAGSchema.safeParse({
      tenureStart: '2016',
      tenureEnd: '2020',
      translations: { en: { name: 'Daniel Yaw Domelevo' }, ak: { description: 'Akan text' } }
    })
    expect(result.success).toBe(true)
  })

  it('keeps the Auditor-General message rule that Akan is all or nothing', () => {
    const found = errorsOf(
      auditorGeneralMessageSchema.safeParse({
        translations: {
          en: { name: 'N', title: 'T', excerpt: 'E', fullMessage: 'F' },
          ak: { name: 'Akan name' }
        }
      })
    )
    expect(found['translations.ak']).toBeDefined()
    expect(found['translations.ak.fullMessage']).toBe(AKAN_REQUIRED)
  })
})
