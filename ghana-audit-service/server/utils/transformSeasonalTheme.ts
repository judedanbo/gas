import type { PublicSeasonalTheme } from '~/types'
import type { AdminSeasonalTheme, AdminSeasonalThemes } from '~/types/admin'
import type { SeasonalThemeRow } from '../database/schema'
import {
  SEASONAL_THEMES,
  SEASONAL_THEME_KEYS,
  defaultSettingsForTheme,
  normalizeSeasonalEffects,
  restrictEffectsToTheme,
  seasonKey,
  seasonalThemeStatus,
  themesByPriority,
  type SeasonalEffects,
  type SeasonalThemeKey
} from '../../utils/seasonalTheme'

function iso(value: Date | string | null): string | null {
  return value == null ? null : new Date(value).toISOString()
}

/** A theme's row, if it has been saved (one per theme: `theme` is unique). */
function rowFor(
  rows: readonly SeasonalThemeRow[],
  theme: SeasonalThemeKey
): SeasonalThemeRow | undefined {
  return rows.find((row) => row.theme === theme)
}

/**
 * Stored effects as this theme has them: anything it doesn't offer is off.
 * Only the theme's own are read, so the rule that the bunting beats the lights
 * (normalizeSeasonalEffects) can't switch off Christmas lights saved beside
 * bunting before the themes were separated.
 */
function themeEffects(theme: SeasonalThemeKey, value: unknown): SeasonalEffects {
  const stored = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>
  const own = Object.fromEntries(SEASONAL_THEMES[theme].offers.map((key) => [key, stored[key]]))
  return restrictEffectsToTheme(theme, normalizeSeasonalEffects(own))
}

/** One theme for the public site: null unless live at `now` and showing at least one effect. */
function publicTheme(
  theme: SeasonalThemeKey,
  row: SeasonalThemeRow,
  now: Date
): PublicSeasonalTheme | null {
  if (seasonalThemeStatus(row, now) !== 'live') return null

  const effects = themeEffects(theme, row.effects)
  const greetingEn = row.greetingEn?.trim()
  const result: PublicSeasonalTheme = {
    key: theme,
    season: seasonKey(theme, row.startsAt, now),
    endsAt: iso(row.endsAt),
    snow: effects.snow.enabled ? { pages: effects.snow.pages } : null,
    lights: effects.lights.enabled,
    confetti:
      effects.confetti.burst || effects.confetti.continuous ? { ...effects.confetti } : null,
    bunting: effects.bunting.enabled,
    greeting:
      effects.greeting.enabled && greetingEn
        ? {
            en: greetingEn,
            ak: row.greetingAk?.trim() || null,
            linkUrl: row.greetingLinkUrl || null
          }
        : null
  }
  const showsSomething =
    result.snow || result.lights || result.confetti || result.bunting || result.greeting
  return showsSomething ? result : null
}

/**
 * The theme for the public site: the first, highest priority first
 * (themesByPriority — the launch over Christmas), whose row is live and shows
 * at least one of its own effects; null when there is none. Only what the
 * decorations need — no admin fields.
 */
export function toPublicSeasonalTheme(
  rows: readonly SeasonalThemeRow[],
  now: Date
): PublicSeasonalTheme | null {
  for (const theme of themesByPriority()) {
    const row = rowFor(rows, theme)
    const shown = row ? publicTheme(theme, row, now) : null
    if (shown) return shown
  }
  return null
}

/** One theme's settings for the admin page — its built-in defaults until its first save. */
export function toAdminSeasonalTheme(
  theme: SeasonalThemeKey,
  row: SeasonalThemeRow | null | undefined,
  now: Date = new Date()
): AdminSeasonalTheme {
  if (!row) {
    return { isStored: false, updatedAt: null, settings: defaultSettingsForTheme(theme, now) }
  }
  return {
    isStored: true,
    updatedAt: iso(row.updatedAt),
    settings: {
      isEnabled: row.isEnabled,
      theme,
      startsAt: iso(row.startsAt),
      endsAt: iso(row.endsAt),
      effects: themeEffects(theme, row.effects),
      greetingEn: row.greetingEn,
      greetingAk: row.greetingAk,
      greetingLinkUrl: row.greetingLinkUrl
    }
  }
}

/** Every theme's settings, one entry per SEASONAL_THEME_KEYS in that order. */
export function toAdminSeasonalThemes(
  rows: readonly SeasonalThemeRow[],
  now: Date = new Date()
): AdminSeasonalThemes {
  return {
    themes: SEASONAL_THEME_KEYS.map((theme) =>
      toAdminSeasonalTheme(theme, rowFor(rows, theme), now)
    )
  }
}
