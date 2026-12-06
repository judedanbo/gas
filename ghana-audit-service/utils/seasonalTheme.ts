/**
 * Seasonal theme — festive decorations on the public site for a set period,
 * managed at /admin/seasonal-theme (table `seasonal_theme`). Shared by the
 * server (validation, the public API) and the browser (the decorations and the
 * admin form), so both read the schedule the same way.
 *
 * A theme is a preset here — Christmas, or the launch of the new website —
 * and each is its own set-up: its own row (SEASONAL_THEME_IDS), switch, dates,
 * greeting and effects, of which it offers only its own (`offers`). Each has
 * its own look too: the visitors' on/off button (`toggle`) and, for the
 * launch, a "New website" label before the greeting. When several are live at
 * once, visitors see the one with the highest `priority`. A preset also gives
 * what its admin form starts from and names the season a visitor's "turn off"
 * choice belongs to. Adding a theme is a code change (a key, a preset, a row
 * id, any new effect), not a migration: `theme` is a varchar and `effects` is
 * JSON.
 */
import { getPopupStatus } from './popupStatus'
import { splitLocalePrefix } from './languageCatalog'

/** @deprecated The Christmas row: use SEASONAL_THEME_IDS, one row per theme. */
export const SEASONAL_THEME_ID = 1

export const SEASONAL_THEME_KEYS = ['christmas', 'launch'] as const
export type SeasonalThemeKey = (typeof SEASONAL_THEME_KEYS)[number]

/** Each theme's row in `seasonal_theme`: fixed, so a save always lands on its own. */
export const SEASONAL_THEME_IDS: Readonly<Record<SeasonalThemeKey, number>> = {
  christmas: 1,
  launch: 2
}

export function isSeasonalThemeKey(value: unknown): value is SeasonalThemeKey {
  return typeof value === 'string' && (SEASONAL_THEME_KEYS as readonly string[]).includes(value)
}

/** Where a falling effect (snow, continuous confetti) shows. */
export const EFFECT_PAGES = ['home', 'all'] as const
export type EffectPages = (typeof EFFECT_PAGES)[number]

export const SEASONAL_EFFECT_KEYS = ['snow', 'lights', 'confetti', 'bunting', 'greeting'] as const
export type SeasonalEffectKey = (typeof SEASONAL_EFFECT_KEYS)[number]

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
  /** When several themes are live at once, visitors see the highest priority. */
  priority: number
  /** The effects this theme has; any other stays off (restrictEffectsToTheme). */
  offers: readonly SeasonalEffectKey[]
  /** The visitors' on/off button: its icon, and the i18n keys of its name and tooltips. */
  toggle: { icon: string; labelKey: string; turnOffKey: string; turnOnKey: string }
  /** i18n key of a label shown before the greeting (the launch's "New website"). */
  greetingBadgeKey?: string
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
    },
    priority: 1,
    offers: ['snow', 'lights', 'greeting'],
    toggle: {
      icon: 'heroicons:sparkles',
      labelKey: 'seasonal.effects',
      turnOffKey: 'seasonal.turnOff',
      turnOnKey: 'seasonal.turnOn'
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
    },
    // Shown over Christmas while both are live.
    priority: 2,
    offers: ['confetti', 'bunting', 'greeting'],
    toggle: {
      icon: 'heroicons:rocket-launch',
      labelKey: 'seasonal.launch.effects',
      turnOffKey: 'seasonal.launch.turnOff',
      turnOnKey: 'seasonal.launch.turnOn'
    },
    greetingBadgeKey: 'seasonal.launch.badge'
  }
}

/** A copy of the effects a theme starts with. */
export function themeDefaultEffects(theme: SeasonalThemeKey): SeasonalEffects {
  return JSON.parse(JSON.stringify(SEASONAL_THEMES[theme].effects)) as SeasonalEffects
}

/** The effects as this theme has them: any it doesn't offer is off. */
export function restrictEffectsToTheme(
  theme: SeasonalThemeKey,
  effects: SeasonalEffects
): SeasonalEffects {
  const has = (key: SeasonalEffectKey) => SEASONAL_THEMES[theme].offers.includes(key)
  return {
    snow: { enabled: has('snow') && effects.snow.enabled, pages: effects.snow.pages },
    lights: { enabled: has('lights') && effects.lights.enabled },
    confetti: {
      burst: has('confetti') && effects.confetti.burst,
      continuous: has('confetti') && effects.confetti.continuous,
      pages: effects.confetti.pages
    },
    bunting: { enabled: has('bunting') && effects.bunting.enabled },
    greeting: { enabled: has('greeting') && effects.greeting.enabled }
  }
}

/** The theme keys, highest priority first: the order in which a live theme is chosen. */
export function themesByPriority(): SeasonalThemeKey[] {
  return [...SEASONAL_THEME_KEYS].sort(
    (a, b) => SEASONAL_THEMES[b].priority - SEASONAL_THEMES[a].priority
  )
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

/** What a theme's admin form starts from, until its first save. */
export function defaultSettingsForTheme(
  theme: SeasonalThemeKey,
  now: Date = new Date()
): SeasonalThemeSettings {
  return {
    isEnabled: false,
    theme,
    ...seasonDates(theme, now),
    effects: themeDefaultEffects(theme),
    greetingEn: SEASONAL_THEMES[theme].greeting,
    greetingAk: null,
    greetingLinkUrl: null
  }
}

/** What the Christmas form starts from, until its first save. */
export function defaultSeasonalThemeSettings(now: Date = new Date()): SeasonalThemeSettings {
  return defaultSettingsForTheme('christmas', now)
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
