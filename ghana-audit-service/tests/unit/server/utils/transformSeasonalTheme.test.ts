import { describe, it, expect } from 'vitest'
import {
  toAdminSeasonalTheme,
  toAdminSeasonalThemes,
  toPublicSeasonalTheme
} from '../../../../server/utils/transformSeasonalTheme'
import type { SeasonalThemeRow } from '../../../../server/database/schema'
import { SEASONAL_THEME_KEYS, defaultSettingsForTheme } from '../../../../utils/seasonalTheme'

const row: SeasonalThemeRow = {
  id: 1,
  isEnabled: true,
  theme: 'christmas',
  startsAt: new Date('2026-12-15T00:00:00.000Z'),
  endsAt: new Date('2027-01-07T00:00:00.000Z'),
  effects: {
    snow: { enabled: true, pages: 'home' },
    lights: { enabled: true },
    confetti: { burst: false, continuous: false, pages: 'home' },
    bunting: { enabled: false },
    greeting: { enabled: true }
  },
  greetingEn: "Season's Greetings",
  greetingAk: null,
  greetingLinkUrl: '/media/news/christmas-message',
  updatedBy: 3,
  updatedAt: new Date('2026-12-10T08:00:00.000Z')
}
const during = new Date('2026-12-20T12:00:00.000Z')

/** The launch's row: 14 – 28 December, confetti burst, bunting and its greeting. */
const launchRow: SeasonalThemeRow = {
  ...row,
  id: 2,
  theme: 'launch',
  startsAt: new Date('2026-12-14T00:00:00.000Z'),
  endsAt: new Date('2026-12-28T00:00:00.000Z'),
  effects: {
    snow: { enabled: false, pages: 'home' },
    lights: { enabled: false },
    confetti: { burst: true, continuous: false, pages: 'home' },
    bunting: { enabled: true },
    greeting: { enabled: true }
  },
  greetingEn: 'Welcome to the new website',
  greetingLinkUrl: null
}

const noEffects = {
  snow: { enabled: false, pages: 'home' as const },
  lights: { enabled: false },
  confetti: { burst: false, continuous: false, pages: 'home' as const },
  bunting: { enabled: false },
  greeting: { enabled: false }
}

describe('toPublicSeasonalTheme', () => {
  it('gives the public site only what the decorations need', () => {
    expect(toPublicSeasonalTheme([row], during)).toEqual({
      key: 'christmas',
      season: 'christmas-2026',
      endsAt: '2027-01-07T00:00:00.000Z',
      snow: { pages: 'home' },
      lights: true,
      confetti: null,
      bunting: false,
      greeting: { en: "Season's Greetings", ak: null, linkUrl: '/media/news/christmas-message' }
    })
  })

  it('gives the launch its own effects: the confetti and the bunting', () => {
    expect(toPublicSeasonalTheme([launchRow], during)).toEqual({
      key: 'launch',
      season: 'launch-2026',
      endsAt: '2026-12-28T00:00:00.000Z',
      snow: null,
      lights: false,
      confetti: { burst: true, continuous: false, pages: 'home' },
      bunting: true,
      greeting: { en: 'Welcome to the new website', ak: null, linkUrl: null }
    })
  })

  it('shows the launch over Christmas while both are live, whatever the row order', () => {
    expect(toPublicSeasonalTheme([row, launchRow], during)?.key).toBe('launch')
    expect(toPublicSeasonalTheme([launchRow, row], during)?.key).toBe('launch')
  })

  it('shows Christmas once the launch has ended, or while it is switched off', () => {
    const afterLaunch = new Date('2026-12-28T00:00:00.000Z')
    expect(toPublicSeasonalTheme([row, launchRow], afterLaunch)?.key).toBe('christmas')
    const launchOff = { ...launchRow, isEnabled: false }
    expect(toPublicSeasonalTheme([row, launchOff], during)?.key).toBe('christmas')
  })

  it('passes over a live launch that has nothing of its own to show', () => {
    // Only Christmas effects stored on the launch row: none of them is the launch's.
    const launchWithSnow = {
      ...launchRow,
      effects: { ...noEffects, snow: { enabled: true, pages: 'all' as const } }
    }
    expect(toPublicSeasonalTheme([row, launchWithSnow], during)?.key).toBe('christmas')
    expect(toPublicSeasonalTheme([launchWithSnow], during)).toBeNull()
  })

  it("never sends an effect the theme doesn't offer", () => {
    const everything = {
      snow: { enabled: true, pages: 'all' as const },
      lights: { enabled: true },
      confetti: { burst: true, continuous: true, pages: 'all' as const },
      bunting: { enabled: true },
      greeting: { enabled: true }
    }
    expect(toPublicSeasonalTheme([{ ...row, effects: everything }], during)).toMatchObject({
      snow: { pages: 'all' },
      lights: true,
      confetti: null,
      bunting: false
    })
    expect(toPublicSeasonalTheme([{ ...launchRow, effects: everything }], during)).toMatchObject({
      snow: null,
      lights: false,
      confetti: { burst: true, continuous: true, pages: 'all' },
      bunting: true
    })
  })

  it('is null with no row, when switched off, before the start and from the end', () => {
    expect(toPublicSeasonalTheme([], during)).toBeNull()
    expect(toPublicSeasonalTheme([{ ...row, isEnabled: false }], during)).toBeNull()
    expect(toPublicSeasonalTheme([row], new Date('2026-12-14T23:59:59.000Z'))).toBeNull()
    expect(toPublicSeasonalTheme([row], new Date('2027-01-07T00:00:00.000Z'))).toBeNull()
  })

  it('drops a greeting with no English text, and is null when nothing is left to show', () => {
    expect(toPublicSeasonalTheme([{ ...row, greetingEn: '  ' }], during)?.greeting).toBeNull()
    const greetingOnly = { ...noEffects, greeting: { enabled: true } }
    expect(
      toPublicSeasonalTheme([{ ...row, effects: greetingOnly, greetingEn: null }], during)
    ).toBeNull()
  })

  it('counts a confetti burst alone as something the launch shows', () => {
    const burstOnly = {
      ...noEffects,
      confetti: { burst: true, continuous: false, pages: 'home' as const }
    }
    expect(toPublicSeasonalTheme([{ ...launchRow, effects: burstOnly }], during)?.confetti).toEqual(
      { burst: true, continuous: false, pages: 'home' }
    )
  })

  it('shows nothing for a theme this build does not know', () => {
    expect(toPublicSeasonalTheme([{ ...row, theme: 'halloween' }], during)).toBeNull()
  })
})

describe('toAdminSeasonalTheme', () => {
  it("starts from the theme's built-in defaults before its first save", () => {
    const now = new Date('2026-12-01T00:00:00.000Z')
    const christmas = toAdminSeasonalTheme('christmas', null, now)
    expect(christmas.isStored).toBe(false)
    expect(christmas.updatedAt).toBeNull()
    expect(christmas.settings).toMatchObject({
      isEnabled: false,
      theme: 'christmas',
      startsAt: '2026-12-15T00:00:00.000Z',
      endsAt: '2027-01-07T00:00:00.000Z'
    })
    expect(toAdminSeasonalTheme('launch', undefined, now)).toEqual({
      isStored: false,
      updatedAt: null,
      settings: defaultSettingsForTheme('launch', now)
    })
  })

  it('returns what was saved, with dates as ISO strings', () => {
    expect(toAdminSeasonalTheme('christmas', row)).toEqual({
      isStored: true,
      updatedAt: '2026-12-10T08:00:00.000Z',
      settings: {
        isEnabled: true,
        theme: 'christmas',
        startsAt: '2026-12-15T00:00:00.000Z',
        endsAt: '2027-01-07T00:00:00.000Z',
        effects: row.effects,
        greetingEn: "Season's Greetings",
        greetingAk: null,
        greetingLinkUrl: '/media/news/christmas-message'
      }
    })
  })

  it("shows the theme's own effects only, keeping Christmas lights saved beside bunting", () => {
    const both = { ...row.effects, bunting: { enabled: true } }
    expect(toAdminSeasonalTheme('christmas', { ...row, effects: both }).settings.effects).toEqual(
      row.effects
    )
  })
})

describe('toAdminSeasonalThemes', () => {
  it('gives one entry per theme, in SEASONAL_THEME_KEYS order, stored or not', () => {
    const now = new Date('2026-12-01T00:00:00.000Z')
    const { themes } = toAdminSeasonalThemes([launchRow], now)
    expect(themes.map((t) => t.settings.theme)).toEqual([...SEASONAL_THEME_KEYS])
    expect(themes[0]).toEqual(toAdminSeasonalTheme('christmas', null, now))
    expect(themes[1]).toEqual(toAdminSeasonalTheme('launch', launchRow, now))
    expect(themes[1].isStored).toBe(true)
  })

  it('reads both rows', () => {
    const { themes } = toAdminSeasonalThemes([launchRow, row])
    expect(themes.map((t) => [t.settings.theme, t.isStored])).toEqual([
      ['christmas', true],
      ['launch', true]
    ])
  })
})
