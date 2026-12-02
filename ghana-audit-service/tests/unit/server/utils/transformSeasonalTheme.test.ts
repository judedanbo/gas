import { describe, it, expect } from 'vitest'
import {
  toAdminSeasonalTheme,
  toPublicSeasonalTheme
} from '../../../../server/utils/transformSeasonalTheme'
import type { SeasonalThemeRow } from '../../../../server/database/schema'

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

describe('toPublicSeasonalTheme', () => {
  it('gives the public site only what the decorations need', () => {
    expect(toPublicSeasonalTheme(row, during)).toEqual({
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

  it('gives the launch effects: the confetti and the bunting', () => {
    const launch = toPublicSeasonalTheme(
      {
        ...row,
        theme: 'launch',
        startsAt: new Date('2026-12-14T00:00:00.000Z'),
        effects: {
          ...row.effects,
          lights: { enabled: false },
          confetti: { burst: true, continuous: true, pages: 'all' },
          bunting: { enabled: true }
        }
      },
      during
    )
    expect(launch).toMatchObject({
      key: 'launch',
      season: 'launch-2026',
      snow: { pages: 'home' },
      lights: false,
      confetti: { burst: true, continuous: true, pages: 'all' },
      bunting: true
    })
  })

  it('never sends the lights and the bunting together: the bunting wins', () => {
    const both = { ...row.effects, bunting: { enabled: true } }
    const theme = toPublicSeasonalTheme({ ...row, effects: both }, during)
    expect(theme?.lights).toBe(false)
    expect(theme?.bunting).toBe(true)
  })

  it('is null with no row, when switched off, before the start and from the end', () => {
    expect(toPublicSeasonalTheme(null, during)).toBeNull()
    expect(toPublicSeasonalTheme({ ...row, isEnabled: false }, during)).toBeNull()
    expect(toPublicSeasonalTheme(row, new Date('2026-12-14T23:59:59.000Z'))).toBeNull()
    expect(toPublicSeasonalTheme(row, new Date('2027-01-07T00:00:00.000Z'))).toBeNull()
  })

  it('drops a greeting with no English text, and is null when nothing is left to show', () => {
    expect(toPublicSeasonalTheme({ ...row, greetingEn: '  ' }, during)?.greeting).toBeNull()
    const greetingOnly = {
      snow: { enabled: false, pages: 'home' as const },
      lights: { enabled: false },
      confetti: { burst: false, continuous: false, pages: 'home' as const },
      bunting: { enabled: false },
      greeting: { enabled: true }
    }
    expect(
      toPublicSeasonalTheme({ ...row, effects: greetingOnly, greetingEn: null }, during)
    ).toBeNull()
  })

  it('counts a confetti burst alone as something to show', () => {
    const burstOnly = {
      snow: { enabled: false, pages: 'home' as const },
      lights: { enabled: false },
      confetti: { burst: true, continuous: false, pages: 'home' as const },
      bunting: { enabled: false },
      greeting: { enabled: false }
    }
    expect(toPublicSeasonalTheme({ ...row, effects: burstOnly }, during)?.confetti).toEqual({
      burst: true,
      continuous: false,
      pages: 'home'
    })
  })

  it('shows nothing for a theme this build does not know', () => {
    expect(toPublicSeasonalTheme({ ...row, theme: 'halloween' }, during)).toBeNull()
  })
})

describe('toAdminSeasonalTheme', () => {
  it('starts from the built-in defaults before the first save', () => {
    const admin = toAdminSeasonalTheme(null, new Date('2026-12-01T00:00:00.000Z'))
    expect(admin.isStored).toBe(false)
    expect(admin.updatedAt).toBeNull()
    expect(admin.settings).toMatchObject({
      isEnabled: false,
      theme: 'christmas',
      startsAt: '2026-12-15T00:00:00.000Z',
      endsAt: '2027-01-07T00:00:00.000Z'
    })
  })

  it('returns what was saved, with dates as ISO strings', () => {
    expect(toAdminSeasonalTheme(row)).toEqual({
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
})
