import { describe, it, expect } from 'vitest'
import {
  DEFAULT_SEASONAL_GREETING,
  SEASONAL_THEMES,
  defaultSeasonalThemeSettings,
  hasAnySeasonalEffect,
  normalizeSeasonalEffects,
  seasonDates,
  seasonKey,
  seasonalGreetingText,
  seasonalThemeExcluded,
  seasonalThemeStatus,
  themeDefaultEffects,
  SEASONAL_THEME_IDS,
  SEASONAL_THEME_KEYS,
  defaultSettingsForTheme,
  restrictEffectsToTheme,
  themesByPriority,
  type SeasonalEffects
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
    confetti: { burst: false, continuous: false, pages: 'home' },
    bunting: { enabled: false },
    greeting: { enabled: false }
  }

  it('reads anything missing or malformed as off', () => {
    expect(normalizeSeasonalEffects(null)).toEqual(off)
    expect(normalizeSeasonalEffects('snow')).toEqual(off)
    expect(normalizeSeasonalEffects({ lights: { enabled: 'yes' } })).toEqual(off)
    expect(normalizeSeasonalEffects({ confetti: { burst: 1 }, bunting: 'on' })).toEqual(off)
  })

  it('keeps valid values; an unknown page setting means the home page', () => {
    expect(
      normalizeSeasonalEffects({
        snow: { enabled: true, pages: 'all' },
        lights: { enabled: true },
        confetti: { burst: true, continuous: true, pages: 'all' }
      })
    ).toEqual({
      snow: { enabled: true, pages: 'all' },
      lights: { enabled: true },
      confetti: { burst: true, continuous: true, pages: 'all' },
      bunting: { enabled: false },
      greeting: { enabled: false }
    })
    expect(
      normalizeSeasonalEffects({ snow: { enabled: true, pages: 'everywhere' } }).snow.pages
    ).toBe('home')
    expect(
      normalizeSeasonalEffects({ confetti: { continuous: true, pages: 'x' } }).confetti.pages
    ).toBe('home')
  })

  // The lights are Christmas's and the bunting the launch's: each theme keeps
  // its own (restrictEffectsToTheme), so neither overrides the other here.
  it('reads the lights and the bunting as stored', () => {
    const effects = normalizeSeasonalEffects({
      lights: { enabled: true },
      bunting: { enabled: true }
    })
    expect(effects.lights.enabled).toBe(true)
    expect(effects.bunting.enabled).toBe(true)
  })
})

describe('hasAnySeasonalEffect', () => {
  it('is true when any one effect is on, false when none is', () => {
    const none = normalizeSeasonalEffects(null)
    expect(hasAnySeasonalEffect(none)).toBe(false)
    expect(hasAnySeasonalEffect({ ...none, confetti: { ...none.confetti, burst: true } })).toBe(
      true
    )
    expect(hasAnySeasonalEffect({ ...none, bunting: { enabled: true } })).toBe(true)
    expect(hasAnySeasonalEffect({ ...none, greeting: { enabled: true } })).toBe(true)
  })
})

describe('website launch theme', () => {
  it('runs from the start of today (GMT) for two weeks', () => {
    expect(seasonDates('launch', new Date('2026-12-02T15:40:00.000Z'))).toEqual({
      startsAt: '2026-12-02T00:00:00.000Z',
      endsAt: '2026-12-16T00:00:00.000Z'
    })
  })

  it('names its season after the year it starts', () => {
    expect(seasonKey('launch', '2027-01-12T00:00:00.000Z')).toBe('launch-2027')
    expect(seasonKey('launch', null, new Date('2026-12-02T10:00:00.000Z'))).toBe('launch-2026')
  })

  it('starts with the confetti burst, the bunting and a welcome greeting', () => {
    expect(themeDefaultEffects('launch')).toEqual({
      snow: { enabled: false, pages: 'home' },
      lights: { enabled: false },
      confetti: { burst: true, continuous: false, pages: 'home' },
      bunting: { enabled: true },
      greeting: { enabled: true }
    })
    expect(SEASONAL_THEMES.launch.greeting).toBe('Welcome to the new Ghana Audit Service website')
  })

  it('hands out copies, so editing one never changes the preset', () => {
    const effects = themeDefaultEffects('launch')
    effects.bunting.enabled = false
    expect(SEASONAL_THEMES.launch.effects.bunting.enabled).toBe(true)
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
  it("starts switched off, with this season's dates and Christmas's effects", () => {
    expect(defaultSeasonalThemeSettings(new Date('2026-12-01T00:00:00.000Z'))).toEqual({
      isEnabled: false,
      theme: 'christmas',
      startsAt: '2026-12-15T00:00:00.000Z',
      endsAt: '2027-01-07T00:00:00.000Z',
      effects: {
        snow: { enabled: true, pages: 'home' },
        lights: { enabled: true },
        confetti: { burst: false, continuous: false, pages: 'home' },
        bunting: { enabled: false },
        greeting: { enabled: true }
      },
      greetingEn: DEFAULT_SEASONAL_GREETING,
      greetingAk: null,
      greetingLinkUrl: null
    })
  })
})

describe('each theme is its own set-up', () => {
  const everything: SeasonalEffects = {
    snow: { enabled: true, pages: 'all' },
    lights: { enabled: true },
    confetti: { burst: true, continuous: true, pages: 'all' },
    bunting: { enabled: true },
    greeting: { enabled: true }
  }

  it('has its own row and its own effects, and the launch shows over Christmas', () => {
    expect(SEASONAL_THEME_IDS).toEqual({ christmas: 1, launch: 2 })
    expect(SEASONAL_THEMES.christmas.offers).toEqual(['snow', 'lights', 'greeting'])
    expect(SEASONAL_THEMES.launch.offers).toEqual(['confetti', 'bunting', 'greeting'])
    expect(themesByPriority()).toEqual(['launch', 'christmas'])
  })

  it('switches off the effects a theme does not offer', () => {
    expect(restrictEffectsToTheme('christmas', everything)).toEqual({
      ...everything,
      confetti: { burst: false, continuous: false, pages: 'all' },
      bunting: { enabled: false }
    })
    expect(restrictEffectsToTheme('launch', everything)).toEqual({
      ...everything,
      snow: { enabled: false, pages: 'all' },
      lights: { enabled: false }
    })
  })

  it('starts every theme with only the effects it offers', () => {
    for (const key of SEASONAL_THEME_KEYS) {
      expect(restrictEffectsToTheme(key, themeDefaultEffects(key))).toEqual(
        themeDefaultEffects(key)
      )
    }
  })

  it('gives the launch its own button and the "New website" label', () => {
    expect(SEASONAL_THEMES.launch.toggle).toEqual({
      icon: 'heroicons:rocket-launch',
      labelKey: 'seasonal.launch.effects',
      turnOffKey: 'seasonal.launch.turnOff',
      turnOnKey: 'seasonal.launch.turnOn'
    })
    expect(SEASONAL_THEMES.launch.greetingBadgeKey).toBe('seasonal.launch.badge')
    expect(SEASONAL_THEMES.christmas.toggle.labelKey).toBe('seasonal.effects')
    expect(SEASONAL_THEMES.christmas.greetingBadgeKey).toBeUndefined()
  })

  it('starts each set-up switched off, with its own dates, effects and greeting', () => {
    const launch = defaultSettingsForTheme('launch', new Date('2026-12-06T09:00:00.000Z'))
    expect(launch).toMatchObject({
      isEnabled: false,
      theme: 'launch',
      startsAt: '2026-12-06T00:00:00.000Z',
      endsAt: '2026-12-20T00:00:00.000Z',
      greetingEn: 'Welcome to the new Ghana Audit Service website'
    })
    expect(launch.effects).toEqual(themeDefaultEffects('launch'))
  })
})
