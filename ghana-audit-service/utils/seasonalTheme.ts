/**
 * Seasonal theme — festive decorations on the public site for a set period,
 * managed at /admin/seasonal-theme (table `seasonal_theme`). Shared by the
 * server (validation, the public API) and the browser (the decorations and the
 * admin form), so both read the schedule the same way.
 *
 * A theme is a preset here; Christmas is the only one for now. Adding one is a
 * code change (a key, a preset, any new effect), not a migration: `theme` is a
 * varchar and `effects` is JSON.
 */
import { getPopupStatus } from './popupStatus'
import { splitLocalePrefix } from './languageCatalog'

/** The settings row — there is only ever one. */
export const SEASONAL_THEME_ID = 1

export const SEASONAL_THEME_KEYS = ['christmas'] as const
export type SeasonalThemeKey = (typeof SEASONAL_THEME_KEYS)[number]

/** A day of the year, GMT. `month` is 1–12. */
interface MonthDay {
  month: number
  day: number
}

export interface SeasonalThemePreset {
  label: string
  /** The usual dates, for the admin's one-click fill. The end is exclusive. */
  season: { start: MonthDay; end: MonthDay }
}

export const SEASONAL_THEMES: Record<SeasonalThemeKey, SeasonalThemePreset> = {
  // 15 December up to (not including) 7 January: all of 6 January is in.
  christmas: {
    label: 'Christmas',
    season: { start: { month: 12, day: 15 }, end: { month: 1, day: 7 } }
  }
}

export function isSeasonalThemeKey(value: unknown): value is SeasonalThemeKey {
  return typeof value === 'string' && (SEASONAL_THEME_KEYS as readonly string[]).includes(value)
}

export const SNOW_PAGES = ['home', 'all'] as const
export type SnowPages = (typeof SNOW_PAGES)[number]

export interface SeasonalEffects {
  snow: { enabled: boolean; pages: SnowPages }
  lights: { enabled: boolean }
  greeting: { enabled: boolean }
}

/** Longest greeting accepted: it has to fit on one line of the top bar. */
export const SEASONAL_GREETING_MAX_LENGTH = 80

export const DEFAULT_SEASONAL_GREETING = "Season's Greetings from the Ghana Audit Service"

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

function utcDate(year: number, { month, day }: MonthDay): Date {
  return new Date(Date.UTC(year, month - 1, day))
}

/**
 * The preset's usual dates for the season `now` falls in — or the next one,
 * once this one has ended. On 1 December 2026: 15 Dec 2026 – 7 Jan 2027.
 */
export function seasonDates(
  theme: SeasonalThemeKey,
  now: Date = new Date()
): { startsAt: string; endsAt: string } {
  const { start, end } = SEASONAL_THEMES[theme].season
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
 * Names one season, e.g. "christmas-2026" — the year it starts. A visitor's
 * "turn off" choice is kept per season, so it holds through New Year and
 * resets next time.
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

/** Stored effects, made safe to use: anything missing or malformed reads as off. */
export function normalizeSeasonalEffects(value: unknown): SeasonalEffects {
  const stored = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>
  const isOn = (part: unknown) =>
    typeof part === 'object' && part !== null && (part as { enabled?: unknown }).enabled === true
  const snow = stored.snow as { pages?: unknown } | undefined
  return {
    snow: { enabled: isOn(stored.snow), pages: snow?.pages === 'all' ? 'all' : 'home' },
    lights: { enabled: isOn(stored.lights) },
    greeting: { enabled: isOn(stored.greeting) }
  }
}

export function defaultSeasonalEffects(): SeasonalEffects {
  return {
    snow: { enabled: true, pages: 'home' },
    lights: { enabled: true },
    greeting: { enabled: true }
  }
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
