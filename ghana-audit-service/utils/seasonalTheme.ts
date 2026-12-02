/**
 * Seasonal theme — festive decorations on the public site for a set period,
 * managed at /admin/seasonal-theme (table `seasonal_theme`). Shared by the
 * server (validation, the public API) and the browser (the decorations and the
 * admin form), so both read the schedule the same way.
 *
 * A theme is a preset here — Christmas, or the launch of the new website. It
 * gives the greeting, dates and effects the admin form starts from, and names
 * the season a visitor's "turn off" choice belongs to. Every effect works with
 * every theme, so an editor can combine them (snow alongside the launch
 * confetti, say); only the string lights and the flag bunting exclude each
 * other, as both hang from the top bar's bottom edge. Adding a theme is a code
 * change (a key, a preset, any new effect), not a migration: `theme` is a
 * varchar and `effects` is JSON.
 */
import { getPopupStatus } from './popupStatus'
import { splitLocalePrefix } from './languageCatalog'

/** The settings row — there is only ever one. */
export const SEASONAL_THEME_ID = 1

export const SEASONAL_THEME_KEYS = ['christmas', 'launch'] as const
export type SeasonalThemeKey = (typeof SEASONAL_THEME_KEYS)[number]

export function isSeasonalThemeKey(value: unknown): value is SeasonalThemeKey {
  return typeof value === 'string' && (SEASONAL_THEME_KEYS as readonly string[]).includes(value)
}

/** Where a falling effect (snow, continuous confetti) shows. */
export const EFFECT_PAGES = ['home', 'all'] as const
export type EffectPages = (typeof EFFECT_PAGES)[number]

export interface SeasonalEffects {
  /** Snow falling over the page, the whole time. */
  snow: { enabled: boolean; pages: EffectPages }
  /** String lights along the top bar's bottom edge. Never with `bunting`. */
  lights: { enabled: boolean }
  /**
   * Confetti in the Ghana flag colours: a burst of a few seconds when a
   * visitor arrives (once per visit), and/or a fall the whole time.
   */
  confetti: { burst: boolean; continuous: boolean; pages: EffectPages }
  /** Flag-colour pennants along the top bar's bottom edge. Never with `lights`. */
  bunting: { enabled: boolean }
  /** The one-line greeting in the top bar. */
  greeting: { enabled: boolean }
}

/** Whether any effect is switched on. */
export function hasAnySeasonalEffect(effects: SeasonalEffects): boolean {
  return (
    effects.snow.enabled ||
    effects.lights.enabled ||
    effects.confetti.burst ||
    effects.confetti.continuous ||
    effects.bunting.enabled ||
    effects.greeting.enabled
  )
}

/** A day of the year, GMT. `month` is 1–12. */
interface MonthDay {
  month: number
  day: number
}

/**
 * When a theme usually runs, for the admin's one-click fill (the end is
 * exclusive):
 * - `annual`: the same days every year (Christmas);
 * - `event`: a one-off, from the start of today (GMT) for `days` days.
 */
export type SeasonalThemeDates =
  { kind: 'annual'; start: MonthDay; end: MonthDay } | { kind: 'event'; days: number }

export interface SeasonalThemePreset {
  label: string
  /** Names the one-click dates on the admin page ("Use … (15 Dec – 6 Jan)"). */
  datesLabel: string
  dates: SeasonalThemeDates
  /** The English greeting the form starts from. */
  greeting: string
  /** The effects the form starts from. */
  effects: SeasonalEffects
}

export const DEFAULT_SEASONAL_GREETING = "Season's Greetings from the Ghana Audit Service"

export const SEASONAL_THEMES: Record<SeasonalThemeKey, SeasonalThemePreset> = {
  christmas: {
    label: 'Christmas',
    datesLabel: 'Christmas season dates',
    // 15 December up to (not including) 7 January: all of 6 January is in.
    dates: { kind: 'annual', start: { month: 12, day: 15 }, end: { month: 1, day: 7 } },
    greeting: DEFAULT_SEASONAL_GREETING,
    effects: {
      snow: { enabled: true, pages: 'home' },
      lights: { enabled: true },
      confetti: { burst: false, continuous: false, pages: 'home' },
      bunting: { enabled: false },
      greeting: { enabled: true }
    }
  },
  launch: {
    label: 'Website launch',
    datesLabel: 'the next two weeks',
    // A one-off: from the day it is set up, for two weeks.
    dates: { kind: 'event', days: 14 },
    greeting: 'Welcome to the new Ghana Audit Service website',
    effects: {
      snow: { enabled: false, pages: 'home' },
      lights: { enabled: false },
      confetti: { burst: true, continuous: false, pages: 'home' },
      bunting: { enabled: true },
      greeting: { enabled: true }
    }
  }
}

/** A copy of the effects a theme starts with. */
export function themeDefaultEffects(theme: SeasonalThemeKey): SeasonalEffects {
  return JSON.parse(JSON.stringify(SEASONAL_THEMES[theme].effects)) as SeasonalEffects
}

/** Longest greeting accepted: it has to fit on one line of the top bar. */
export const SEASONAL_GREETING_MAX_LENGTH = 80

/** The settings as the admin edits them. Dates are ISO 8601 (GMT); null = no bound. */
export interface SeasonalThemeSettings {
  isEnabled: boolean
  theme: SeasonalThemeKey
  startsAt: string | null
  endsAt: string | null
  effects: SeasonalEffects
  greetingEn: string | null
  greetingAk: string | null
  greetingLinkUrl: string | null
}

export type SeasonalThemeStatus = 'off' | 'scheduled' | 'live' | 'ended'

/**
 * Where the theme is in its schedule. The pop-ups' rule, on purpose (start
 * inclusive, end exclusive, a missing bound open-ended), so the two can never
 * read a schedule differently.
 */
export function seasonalThemeStatus(
  settings: { isEnabled: boolean; startsAt?: string | Date | null; endsAt?: string | Date | null },
  now: Date = new Date()
): SeasonalThemeStatus {
  const status = getPopupStatus(
    { isActive: settings.isEnabled, startsAt: settings.startsAt, endsAt: settings.endsAt },
    now
  )
  return status === 'inactive' ? 'off' : status
}

const DAY_MS = 24 * 60 * 60 * 1000

function utcDate(year: number, { month, day }: MonthDay): Date {
  return new Date(Date.UTC(year, month - 1, day))
}

/**
 * The preset's usual dates. An annual theme gets the season `now` falls in —
 * or the next one, once this one has ended (on 1 December 2026: 15 Dec 2026 –
 * 7 Jan 2027). A one-off event runs from the start of today (GMT).
 */
export function seasonDates(
  theme: SeasonalThemeKey,
  now: Date = new Date()
): { startsAt: string; endsAt: string } {
  const { dates } = SEASONAL_THEMES[theme]
  if (dates.kind === 'event') {
    const start = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
    return {
      startsAt: new Date(start).toISOString(),
      endsAt: new Date(start + dates.days * DAY_MS).toISOString()
    }
  }

  const { start, end } = dates
  const spansNewYear =
    end.month < start.month || (end.month === start.month && end.day <= start.day)
  const year = now.getUTCFullYear()
  const endsThisYear = now < utcDate(year, end)
  const startYear = spansNewYear ? (endsThisYear ? year - 1 : year) : endsThisYear ? year : year + 1
  return {
    startsAt: utcDate(startYear, start).toISOString(),
    endsAt: utcDate(spansNewYear ? startYear + 1 : startYear, end).toISOString()
  }
}

/**
 * Names one season, e.g. "christmas-2026" or "launch-2026" — the year it
 * starts. A visitor's "turn off" choice is kept per season, so it holds through
 * New Year and resets next time.
 */
export function seasonKey(
  theme: SeasonalThemeKey,
  startsAt: string | Date | null,
  now: Date = new Date()
): string {
  const start = startsAt ? new Date(startsAt) : new Date(seasonDates(theme, now).startsAt)
  return `${theme}-${start.getUTCFullYear()}`
}

/** Akan on Akan pages when there is Akan text; English otherwise, and for every other language. */
export function seasonalGreetingText(
  greeting: { en: string; ak?: string | null },
  locale: string
): string {
  return locale === 'ak' && greeting.ak ? greeting.ak : greeting.en
}

/**
 * Stored effects, made safe to use: anything missing or malformed reads as
 * off, and should the lights and the bunting both be on, the bunting wins.
 */
export function normalizeSeasonalEffects(value: unknown): SeasonalEffects {
  const stored = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>
  const part = (key: string) => {
    const found = stored[key]
    return (found && typeof found === 'object' ? found : {}) as Record<string, unknown>
  }
  const isOn = (key: string, flag = 'enabled') => part(key)[flag] === true
  const pages = (key: string): EffectPages => (part(key).pages === 'all' ? 'all' : 'home')
  const bunting = isOn('bunting')
  return {
    snow: { enabled: isOn('snow'), pages: pages('snow') },
    lights: { enabled: isOn('lights') && !bunting },
    confetti: {
      burst: isOn('confetti', 'burst'),
      continuous: isOn('confetti', 'continuous'),
      pages: pages('confetti')
    },
    bunting: { enabled: bunting },
    greeting: { enabled: isOn('greeting') }
  }
}

/** The effects a Christmas theme starts with. */
export function defaultSeasonalEffects(): SeasonalEffects {
  return themeDefaultEffects('christmas')
}

/** What the admin form starts from, until the first save. */
export function defaultSeasonalThemeSettings(now: Date = new Date()): SeasonalThemeSettings {
  return {
    isEnabled: false,
    theme: 'christmas',
    ...seasonDates('christmas', now),
    effects: defaultSeasonalEffects(),
    greetingEn: DEFAULT_SEASONAL_GREETING,
    greetingAk: null,
    greetingLinkUrl: null
  }
}

/**
 * Pages that never show — or ask for — the theme. CitizensEye promises its
 * visitors anonymity, and the theme request would be logged against their IP
 * under its own route. Keep in step with ANONYMIZED_IP_ROUTE_PREFIXES in
 * server/utils/analytics/fingerprint.ts (a unit test checks).
 */
export const SEASONAL_THEME_EXCLUDED_PATHS = ['/citizenseye']

export function seasonalThemeExcluded(path: string): boolean {
  const { rest } = splitLocalePrefix(path.split(/[?#]/)[0])
  return SEASONAL_THEME_EXCLUDED_PATHS.some(
    (prefix) => rest === prefix || rest.startsWith(`${prefix}/`)
  )
}
