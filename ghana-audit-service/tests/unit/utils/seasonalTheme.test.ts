import { describe, it, expect } from 'vitest'
import {
  DEFAULT_SEASONAL_GREETING,
  defaultSeasonalThemeSettings,
  normalizeSeasonalEffects,
  seasonDates,
  seasonKey,
  seasonalGreetingText,
  seasonalThemeExcluded,
  seasonalThemeStatus
} from '../../../utils/seasonalTheme'
import { ANONYMIZED_IP_ROUTE_PREFIXES } from '../../../server/utils/analytics/fingerprint'

const now = new Date('2026-12-20T12:00:00.000Z')

describe('seasonalThemeStatus', () => {
  it('is off when switched off, whatever the dates say', () => {
    expect(
      seasonalThemeStatus(
        {
          isEnabled: false,
          startsAt: '2026-12-15T00:00:00.000Z',
          endsAt: '2027-01-07T00:00:00.000Z'
        },
        now
      )
    ).toBe('off')
  })

  it('is live when switched on with no dates', () => {
    expect(seasonalThemeStatus({ isEnabled: true, startsAt: null, endsAt: null }, now)).toBe('live')
  })

  it('is scheduled before the start and live from the start instant', () => {
    expect(
      seasonalThemeStatus(
        { isEnabled: true, startsAt: '2026-12-20T12:00:01.000Z', endsAt: null },
        now
      )
    ).toBe('scheduled')
    expect(
      seasonalThemeStatus(
        { isEnabled: true, startsAt: '2026-12-20T12:00:00.000Z', endsAt: null },
        now
      )
    ).toBe('live')
  })

  it('is ended from the end instant', () => {
    expect(
      seasonalThemeStatus(
        { isEnabled: true, startsAt: null, endsAt: '2026-12-20T12:00:00.000Z' },
        now
      )
    ).toBe('ended')
  })
})

describe('seasonDates', () => {
  it('gives this Christmas season in December: 15 December up to 7 January', () => {
    expect(seasonDates('christmas', new Date('2026-12-01T09:00:00.000Z'))).toEqual({
      startsAt: '2026-12-15T00:00:00.000Z',
      endsAt: '2027-01-07T00:00:00.000Z'
    })
  })

  it('still gives the current season on 6 January', () => {
    expect(seasonDates('christmas', new Date('2027-01-06T23:59:00.000Z')).startsAt).toBe(
      '2026-12-15T00:00:00.000Z'
    )
  })

  it('moves on to the next season once this one has ended', () => {
    expect(seasonDates('christmas', new Date('2027-01-07T00:00:00.000Z')).startsAt).toBe(
      '2027-12-15T00:00:00.000Z'
    )
  })
})

describe('seasonKey', () => {
  it('is named after the year the season starts', () => {
    expect(seasonKey('christmas', '2026-12-15T00:00:00.000Z', now)).toBe('christmas-2026')
  })

  it('keeps New Year in the season that started in December', () => {
    expect(seasonKey('christmas', null, new Date('2027-01-03T10:00:00.000Z'))).toBe(
      'christmas-2026'
    )
  })
})

describe('seasonalGreetingText', () => {
  const greeting = { en: "Season's Greetings", ak: 'Akan greeting' }

  it('uses the Akan text on Akan pages', () => {
    expect(seasonalGreetingText(greeting, 'ak')).toBe('Akan greeting')
  })

  it('falls back to English without Akan text, and for every other language', () => {
    expect(seasonalGreetingText({ ...greeting, ak: null }, 'ak')).toBe("Season's Greetings")
    expect(seasonalGreetingText(greeting, 'ee')).toBe("Season's Greetings")
    expect(seasonalGreetingText(greeting, 'en')).toBe("Season's Greetings")
  })
})

describe('normalizeSeasonalEffects', () => {
  const off = {
    snow: { enabled: false, pages: 'home' },
    lights: { enabled: false },
    greeting: { enabled: false }
  }

  it('reads anything missing or malformed as off', () => {
    expect(normalizeSeasonalEffects(null)).toEqual(off)
    expect(normalizeSeasonalEffects('snow')).toEqual(off)
    expect(normalizeSeasonalEffects({ lights: { enabled: 'yes' } })).toEqual(off)
  })

  it('keeps valid values; an unknown snow setting means the home page', () => {
    expect(
      normalizeSeasonalEffects({ snow: { enabled: true, pages: 'all' }, lights: { enabled: true } })
    ).toEqual({
      snow: { enabled: true, pages: 'all' },
      lights: { enabled: true },
      greeting: { enabled: false }
    })
    expect(
      normalizeSeasonalEffects({ snow: { enabled: true, pages: 'everywhere' } }).snow.pages
    ).toBe('home')
  })
})

describe('seasonalThemeExcluded', () => {
  it('leaves out CitizensEye, in any language', () => {
    expect(seasonalThemeExcluded('/citizenseye')).toBe(true)
    expect(seasonalThemeExcluded('/citizenseye/privacy')).toBe(true)
    expect(seasonalThemeExcluded('/ak/citizenseye')).toBe(true)
  })

  it('keeps every other page', () => {
    expect(seasonalThemeExcluded('/')).toBe(false)
    expect(seasonalThemeExcluded('/ak')).toBe(false)
    expect(seasonalThemeExcluded('/reports')).toBe(false)
    expect(seasonalThemeExcluded('/citizenseyes')).toBe(false)
  })

  // From those pages the theme request would be logged against the visitor's IP.
  it('covers every page whose visitors are promised IP anonymity', () => {
    const pages = ANONYMIZED_IP_ROUTE_PREFIXES.filter((prefix) => !prefix.startsWith('/api/'))
    expect(pages.length).toBeGreaterThan(0)
    for (const page of pages) expect(seasonalThemeExcluded(page)).toBe(true)
  })
})

describe('defaultSeasonalThemeSettings', () => {
  it("starts switched off, with this season's dates and every effect on", () => {
    expect(defaultSeasonalThemeSettings(new Date('2026-12-01T00:00:00.000Z'))).toEqual({
      isEnabled: false,
      theme: 'christmas',
      startsAt: '2026-12-15T00:00:00.000Z',
      endsAt: '2027-01-07T00:00:00.000Z',
      effects: {
        snow: { enabled: true, pages: 'home' },
        lights: { enabled: true },
        greeting: { enabled: true }
      },
      greetingEn: DEFAULT_SEASONAL_GREETING,
      greetingAk: null,
      greetingLinkUrl: null
    })
  })
})
