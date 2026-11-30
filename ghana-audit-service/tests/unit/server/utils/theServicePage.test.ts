import { describe, it, expect } from 'vitest'
import { theServicePageSchema } from '~/server/utils/validation'
import {
  theServiceLocale,
  transformAdminTheServicePage,
  transformTheServicePage
} from '~/server/utils/transformTheServicePage'
import type { StoredPageContent } from '~/server/utils/pageContentStore'
import {
  THE_SERVICE_MAX_LINES,
  THE_SERVICE_SECTION_LIMITS,
  defaultTheServiceContent,
  emptyTheServiceContent
} from '~/utils/theServicePage'

function errorsOf(input: unknown): Record<string, string> {
  const parsed = theServicePageSchema.safeParse(input)
  if (parsed.success) return {}
  return Object.fromEntries(
    parsed.error.issues.map((issue) => [issue.path.join('.'), issue.message])
  )
}

function english(change: (text: ReturnType<typeof defaultTheServiceContent>) => void) {
  const en = defaultTheServiceContent()
  change(en)
  return { translations: { en } }
}

describe('theServicePageSchema', () => {
  it('accepts the built-in text as an admin save, unchanged', () => {
    const defaults = defaultTheServiceContent()
    const parsed = theServicePageSchema.parse({ translations: { en: defaults } })
    expect(parsed.translations.en).toEqual(defaults)
    expect(parsed.translations.ak).toBeUndefined()
  })

  it('needs only a title, and fills the rest with empty text', () => {
    const parsed = theServicePageSchema.parse({ translations: { en: { title: ' The Service ' } } })
    expect(parsed.translations.en).toEqual({ ...emptyTheServiceContent(), title: 'The Service' })
    expect(errorsOf({ translations: { en: { title: '  ' } } })).toEqual({
      'translations.en.title': 'Enter the page title'
    })
  })

  it('drops an Akan version with nothing in it and keeps one with any text', () => {
    const en = defaultTheServiceContent()
    const empty = theServicePageSchema.parse({
      translations: { en, ak: emptyTheServiceContent() }
    })
    expect(empty.translations.ak).toBeUndefined()

    // Akan has no required fields: whatever it leaves out shows the English.
    const partial = theServicePageSchema.parse({
      translations: { en, ak: { subtitle: 'Akan subtitle', strategy: { linkLabel: 'Hwɛ' } } }
    })
    expect(partial.translations.ak?.title).toBe('')
    expect(partial.translations.ak?.subtitle).toBe('Akan subtitle')
    expect(partial.translations.ak?.strategy.linkLabel).toBe('Hwɛ')
  })

  it('checks every item of a list', () => {
    expect(
      errorsOf(
        english((en) => {
          en.timeline.items[0].year = ''
          en.timeline.items[1].year = 'A very long label'
          en.timeline.items[2].title = ' '
          en.functions.items[0].icon = 'mdi:not-offered'
          en.functions.items[1].points = ['ok', '  ']
          en.universe.items[0].title = ''
        })
      )
    ).toEqual({
      'translations.en.timeline.items.0.year': 'Enter a year or period',
      'translations.en.timeline.items.1.year': 'Use at most 12 characters, e.g. 1992 or Present',
      'translations.en.timeline.items.2.title': 'Enter a title',
      'translations.en.functions.items.0.icon': 'Pick an icon from the list',
      'translations.en.functions.items.1.points.1': 'Remove empty lines',
      'translations.en.universe.items.0.title': 'Enter a title'
    })
  })

  it('caps the length of each list', () => {
    const errors = errorsOf(
      english((en) => {
        const milestone = en.timeline.items[0]
        en.timeline.items = Array.from({ length: THE_SERVICE_SECTION_LIMITS.timeline + 1 }, () => ({
          ...milestone
        }))
        en.strategy.goals = Array.from({ length: THE_SERVICE_MAX_LINES + 1 }, (_, i) => `Goal ${i}`)
      })
    )
    expect(errors['translations.en.timeline.items']).toBe(
      `Add at most ${THE_SERVICE_SECTION_LIMITS.timeline} items`
    )
    expect(errors['translations.en.strategy.goals']).toBe(
      `Add at most ${THE_SERVICE_MAX_LINES} lines`
    )
  })

  it('only takes safe addresses for the button and the picture', () => {
    const ok = english((en) => {
      en.strategy.linkUrl = 'https://tracker.audit.gov.gh'
      en.strategy.imageUrl = '/uploads/images/plan.png'
    })
    expect(errorsOf(ok)).toEqual({})

    expect(
      errorsOf(
        english((en) => {
          en.strategy.linkUrl = 'javascript:alert(1)'
          en.strategy.imageUrl = 'http://example.com/a.png'
        })
      )
    ).toEqual({
      'translations.en.strategy.linkUrl':
        'Must be a path on this site (e.g. /publications/strategic-plan) or a full http(s) URL',
      'translations.en.strategy.imageUrl': 'Must be an uploaded image or an https URL'
    })
  })

  it('wants both halves of the English button, or neither', () => {
    expect(errorsOf(english((en) => (en.strategy.linkUrl = '')))).toEqual({
      'translations.en.strategy.linkUrl': 'Enter where the button leads'
    })
    expect(errorsOf(english((en) => (en.strategy.linkLabel = '')))).toEqual({
      'translations.en.strategy.linkLabel': 'Enter the button text'
    })
    expect(
      errorsOf(
        english((en) => {
          en.strategy.linkLabel = ''
          en.strategy.linkUrl = ''
        })
      )
    ).toEqual({})
  })
})

describe('theServiceLocale', () => {
  it('is Akan only when asked for, and English otherwise', () => {
    expect(theServiceLocale('ak')).toBe('ak')
    expect(theServiceLocale('ee')).toBe('en')
    expect(theServiceLocale(undefined)).toBe('en')
    expect(theServiceLocale(['ak'])).toBe('en')
  })
})

const nothingStored: StoredPageContent = { translations: {}, updatedAt: null }

function stored(translations: StoredPageContent['translations']): StoredPageContent {
  return { translations, updatedAt: new Date('2026-11-30T10:00:00Z') }
}

describe('transformTheServicePage', () => {
  it('is the built-in page until an admin saves one', () => {
    expect(transformTheServicePage(nothingStored)).toEqual(defaultTheServiceContent())
    expect(transformTheServicePage(nothingStored, 'ak')).toEqual(defaultTheServiceContent())
  })

  it('reads what is stored, as an object or as the JSON text some drivers return', () => {
    const en = { ...defaultTheServiceContent(), title: 'About the Service' }
    for (const row of [en, JSON.stringify(en)]) {
      expect(transformTheServicePage(stored({ en: row })).title).toBe('About the Service')
    }
  })

  it('shows Akan with English wherever Akan is empty', () => {
    const en = { ...defaultTheServiceContent(), title: 'About the Service' }
    const page = transformTheServicePage(stored({ en, ak: { title: 'Adwumadeɛ No' } }), 'ak')
    expect(page.title).toBe('Adwumadeɛ No')
    expect(page.subtitle).toBe(en.subtitle)
    expect(transformTheServicePage(stored({ en, ak: { title: 'Adwumadeɛ No' } })).title).toBe(
      'About the Service'
    )
  })
})

describe('transformAdminTheServicePage', () => {
  it('starts the form from the built-in text while nothing is saved', () => {
    expect(transformAdminTheServicePage(nothingStored)).toEqual({
      isDefault: true,
      updatedAt: null,
      translations: { en: defaultTheServiceContent() }
    })
  })

  it('returns each saved language as entered, without filling the gaps', () => {
    const en = { ...emptyTheServiceContent(), title: 'About the Service' }
    const page = transformAdminTheServicePage(stored({ en, ak: { title: 'Adwumadeɛ No' } }))
    expect(page.isDefault).toBe(false)
    expect(page.updatedAt).toBe('2026-11-30T10:00:00.000Z')
    expect(page.translations.en).toEqual(en)
    expect(page.translations.ak).toEqual({ ...emptyTheServiceContent(), title: 'Adwumadeɛ No' })

    expect(transformAdminTheServicePage(stored({ en })).translations.ak).toBeUndefined()
  })
})
