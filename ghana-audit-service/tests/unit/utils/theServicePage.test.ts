import { describe, it, expect } from 'vitest'
import {
  THE_SERVICE_MAX_LINES,
  THE_SERVICE_SECTION_KEYS,
  THE_SERVICE_SECTION_LIMITS,
  THE_SERVICE_TEXT_LIMITS,
  defaultTheServiceContent,
  emptyTheServiceContent,
  hasRichText,
  isEmptyTheServiceContent,
  isSitePath,
  mergeTheServiceContent,
  normaliseTheServiceContent,
  resolveTheServiceContent,
  type TheServiceContent
} from '~/utils/theServicePage'
import { isAppIcon } from '~/utils/serviceApps'

function content(change: (text: TheServiceContent) => void = () => {}): TheServiceContent {
  const text = emptyTheServiceContent()
  change(text)
  return text
}

describe('defaultTheServiceContent', () => {
  const defaults = defaultTheServiceContent()

  it('fills every part of the page', () => {
    expect(defaults.title).toBe('The Service')
    expect(hasRichText(defaults.story.body)).toBe(true)
    for (const key of THE_SERVICE_SECTION_KEYS) {
      expect(defaults[key].title).not.toBe('')
      expect(defaults[key].items.length).toBeGreaterThan(0)
      expect(defaults[key].items.length).toBeLessThanOrEqual(THE_SERVICE_SECTION_LIMITS[key])
    }
    expect(defaults.strategy.goals.length).toBeGreaterThan(0)
    expect(defaults.strategy.goals.length).toBeLessThanOrEqual(THE_SERVICE_MAX_LINES)
  })

  it('only uses icons the admin form offers', () => {
    const icons = [
      ...defaults.functions.items,
      ...defaults.auditTypes.items,
      ...defaults.independence.items
    ].map((item) => item.icon)
    expect(icons.filter((icon) => !isAppIcon(icon))).toEqual([])
  })

  it('keeps timeline labels short enough for their circle', () => {
    for (const milestone of defaults.timeline.items) {
      expect(milestone.year.length).toBeLessThanOrEqual(THE_SERVICE_TEXT_LIMITS.year)
    }
  })

  it('returns a fresh copy each time', () => {
    defaultTheServiceContent().timeline.items.pop()
    expect(defaultTheServiceContent().timeline.items).toHaveLength(defaults.timeline.items.length)
  })
})

describe('hasRichText', () => {
  it('sees through the markup an emptied editor leaves behind', () => {
    expect(hasRichText('')).toBe(false)
    expect(hasRichText('<p></p>')).toBe(false)
    expect(hasRichText('<p>&nbsp;</p><p> </p>')).toBe(false)
    expect(hasRichText('<p>Since 1910</p>')).toBe(true)
  })

  it('reads the markup as a browser would, not by stripping tags', () => {
    expect(hasRichText('<p><br></p>')).toBe(false)
    expect(hasRichText('<script>alert(1)</script>')).toBe(false)
    expect(hasRichText('<p>Audit &amp; accountability</p>')).toBe(true)
  })
})

describe('isSitePath', () => {
  it('tells a page on this site from another website', () => {
    expect(isSitePath('/publications/strategic-plan')).toBe(true)
    expect(isSitePath('//evil.example/x')).toBe(false)
    expect(isSitePath('https://audit.gov.gh/x')).toBe(false)
  })
})

describe('normaliseTheServiceContent', () => {
  it('fills a missing or broken value with empty text', () => {
    expect(normaliseTheServiceContent(null)).toEqual(emptyTheServiceContent())
    expect(normaliseTheServiceContent('not json')).toEqual(emptyTheServiceContent())
    expect(normaliseTheServiceContent({ timeline: 'nope', story: [] })).toEqual(
      emptyTheServiceContent()
    )
  })

  it('reads stored JSON (string or parsed) and drops what does not fit', () => {
    const stored = {
      title: 'The Service',
      story: { body: '<p>Hello</p>', figure: 115 },
      timeline: { title: 'Journey', items: [{ year: '1910', title: 'Start', extra: 1 }, null] },
      functions: { items: [{ icon: 'heroicons:scale', title: 'Audit', points: ['a', 2, 'b'] }] },
      universe: { items: [{ title: 'Central', entities: 'Ministries' }] },
      strategy: { goals: ['One', null], linkUrl: '/x' }
    }
    for (const raw of [stored, JSON.stringify(stored)]) {
      const text = normaliseTheServiceContent(raw)
      expect(text.title).toBe('The Service')
      expect(text.story).toEqual({ title: '', body: '<p>Hello</p>', figure: '', figureLabel: '' })
      expect(text.timeline).toEqual({
        title: 'Journey',
        intro: '',
        items: [{ year: '1910', title: 'Start', description: '' }]
      })
      expect(text.functions.items[0].points).toEqual(['a', 'b'])
      expect(text.universe.items[0]).toEqual({ title: 'Central', entities: [] })
      expect(text.strategy.goals).toEqual(['One'])
      expect(text.strategy.linkUrl).toBe('/x')
      expect(text.independence).toEqual({ title: '', intro: '', items: [] })
    }
  })

  it('reads the built-in text back unchanged', () => {
    const defaults = defaultTheServiceContent()
    expect(normaliseTheServiceContent(JSON.stringify(defaults))).toEqual(defaults)
  })
})

describe('isEmptyTheServiceContent', () => {
  it('is true only when nothing at all was entered', () => {
    expect(isEmptyTheServiceContent(emptyTheServiceContent())).toBe(true)
    expect(isEmptyTheServiceContent(content((t) => (t.title = '  ')))).toBe(true)
    expect(isEmptyTheServiceContent(content((t) => (t.story.body = '<p></p>')))).toBe(true)
    expect(isEmptyTheServiceContent(content((t) => (t.story.body = '<p>x</p>')))).toBe(false)
    expect(isEmptyTheServiceContent(content((t) => (t.independence.intro = 'x')))).toBe(false)
    expect(isEmptyTheServiceContent(content((t) => t.strategy.goals.push('x')))).toBe(false)
    expect(isEmptyTheServiceContent(content((t) => (t.strategy.imageUrl = '/a.png')))).toBe(false)
    expect(isEmptyTheServiceContent(defaultTheServiceContent())).toBe(false)
  })
})

describe('mergeTheServiceContent', () => {
  const english = defaultTheServiceContent()

  it('takes each empty field from the fallback', () => {
    const akan = content((t) => {
      t.title = 'Adwumadeɛ No'
      t.subtitle = '   '
      t.story.body = '<p></p>'
      t.strategy.linkLabel = 'Hwɛ nhyehyɛeɛ no'
    })
    const merged = mergeTheServiceContent(akan, english)
    expect(merged.title).toBe('Adwumadeɛ No')
    expect(merged.subtitle).toBe(english.subtitle)
    expect(merged.story.body).toBe(english.story.body)
    expect(merged.story.figure).toBe('115+')
    expect(merged.strategy.linkLabel).toBe('Hwɛ nhyehyɛeɛ no')
    expect(merged.strategy.linkUrl).toBe('/publications/strategic-plan')
    expect(merged.strategy.goals).toEqual(english.strategy.goals)
  })

  it('uses a list of its own only when it has items', () => {
    const akan = content((t) => {
      t.timeline.title = 'Yɛn Akwantuo'
      t.timeline.items = [{ year: '1910', title: 'Mfitiaseɛ', description: '' }]
      t.functions.title = 'Nnwuma Titire'
    })
    const merged = mergeTheServiceContent(akan, english)
    expect(merged.timeline.title).toBe('Yɛn Akwantuo')
    expect(merged.timeline.intro).toBe(english.timeline.intro)
    expect(merged.timeline.items.map((item) => item.title)).toEqual(['Mfitiaseɛ'])
    // No Akan functions: the English cards, under the Akan heading.
    expect(merged.functions.title).toBe('Nnwuma Titire')
    expect(merged.functions.items).toEqual(english.functions.items)
  })
})

describe('resolveTheServiceContent', () => {
  it('is the built-in page until something is saved', () => {
    expect(resolveTheServiceContent({})).toEqual(defaultTheServiceContent())
    expect(resolveTheServiceContent({ en: null, ak: null }, 'ak')).toEqual(
      defaultTheServiceContent()
    )
  })

  it('treats the saved English as final, apart from headings', () => {
    const saved = content((t) => {
      t.title = 'About the Service'
      t.timeline.items = [{ year: '2026', title: 'Today', description: '' }]
    })
    const page = resolveTheServiceContent({ en: saved })
    expect(page.title).toBe('About the Service')
    // Emptied on purpose: not refilled from the built-in text.
    expect(page.subtitle).toBe('')
    expect(page.story.body).toBe('')
    expect(page.functions.items).toEqual([])
    expect(page.strategy.goals).toEqual([])
    expect(page.timeline.items).toHaveLength(1)
    // Headings keep their built-in wording when left empty.
    expect(page.story.title).toBe('Our Story')
    expect(page.timeline.title).toBe('Our Historical Journey')
    expect(page.functions.title).toBe('Core Functions')
    expect(page.strategy.title).toBe('Strategic Direction')
  })

  it('shows Akan over English, and English to every other language', () => {
    const en = defaultTheServiceContent()
    const ak = content((t) => (t.title = 'Adwumadeɛ No'))
    const akan = resolveTheServiceContent({ en, ak }, 'ak')
    expect(akan.title).toBe('Adwumadeɛ No')
    expect(akan.subtitle).toBe(en.subtitle)
    expect(akan.timeline.items).toEqual(en.timeline.items)
    expect(resolveTheServiceContent({ en, ak }, 'en').title).toBe('The Service')
    expect(resolveTheServiceContent({ en, ak }).title).toBe('The Service')
  })

  it('does not change what it was given', () => {
    const en = content((t) => (t.title = 'About'))
    const before = JSON.stringify(en)
    resolveTheServiceContent({ en, ak: content((t) => (t.subtitle = 'x')) }, 'ak')
    expect(JSON.stringify(en)).toBe(before)
  })
})
