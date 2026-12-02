import type { PublicSeasonalTheme } from '~/types'
import type { AdminSeasonalTheme } from '~/types/admin'
import type { SeasonalThemeRow } from '../database/schema'
import {
  defaultSeasonalThemeSettings,
  isSeasonalThemeKey,
  normalizeSeasonalEffects,
  seasonKey,
  seasonalThemeStatus
} from '../../utils/seasonalTheme'

function iso(value: Date | string | null): string | null {
  return value == null ? null : new Date(value).toISOString()
}

/**
 * The theme for the public site: null unless it is live at `now` and shows at
 * least one effect. Only what the decorations need — no admin fields.
 */
export function toPublicSeasonalTheme(
  row: SeasonalThemeRow | null,
  now: Date
): PublicSeasonalTheme | null {
  if (!row || !isSeasonalThemeKey(row.theme)) return null
  if (seasonalThemeStatus(row, now) !== 'live') return null

  const effects = normalizeSeasonalEffects(row.effects)
  const greetingEn = row.greetingEn?.trim()
  const theme: PublicSeasonalTheme = {
    key: row.theme,
    season: seasonKey(row.theme, row.startsAt, now),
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
    theme.snow || theme.lights || theme.confetti || theme.bunting || theme.greeting
  return showsSomething ? theme : null
}

/** The settings for the admin page — the built-in defaults until the first save. */
export function toAdminSeasonalTheme(
  row: SeasonalThemeRow | null,
  now: Date = new Date()
): AdminSeasonalTheme {
  if (!row) return { isStored: false, updatedAt: null, settings: defaultSeasonalThemeSettings(now) }
  return {
    isStored: true,
    updatedAt: iso(row.updatedAt),
    settings: {
      isEnabled: row.isEnabled,
      theme: isSeasonalThemeKey(row.theme) ? row.theme : 'christmas',
      startsAt: iso(row.startsAt),
      endsAt: iso(row.endsAt),
      effects: normalizeSeasonalEffects(row.effects),
      greetingEn: row.greetingEn,
      greetingAk: row.greetingAk,
      greetingLinkUrl: row.greetingLinkUrl
    }
  }
}
