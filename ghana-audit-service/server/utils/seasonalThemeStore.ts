/**
 * The seasonal themes' settings rows (`seasonal_theme`): one per theme, at
 * its fixed id (SEASONAL_THEME_IDS). The public endpoint is cached by its
 * route rule (30 s per pod), so reads come straight from the database.
 */
import { getDatabase, schema } from '../database'
import type { SeasonalThemeRow } from '../database/schema'
import { SEASONAL_THEME_IDS } from '../../utils/seasonalTheme'
import type { SeasonalThemeInput } from './validation'

/** Every theme's row; a theme not yet saved has none. */
export async function loadSeasonalThemes(): Promise<SeasonalThemeRow[]> {
  return getDatabase().select().from(schema.seasonalTheme)
}

/** Write one theme's settings: one upsert of its own row. */
export async function saveSeasonalTheme(input: SeasonalThemeInput, userId: number | null) {
  const values = {
    isEnabled: input.isEnabled,
    theme: input.theme,
    startsAt: input.startsAt ? new Date(input.startsAt) : null,
    endsAt: input.endsAt ? new Date(input.endsAt) : null,
    effects: input.effects,
    greetingEn: input.greetingEn || null,
    greetingAk: input.greetingAk || null,
    greetingLinkUrl: input.greetingLinkUrl || null,
    updatedBy: userId
  }
  await getDatabase()
    .insert(schema.seasonalTheme)
    .values({ id: SEASONAL_THEME_IDS[input.theme], ...values })
    .onDuplicateKeyUpdate({ set: values })
}
