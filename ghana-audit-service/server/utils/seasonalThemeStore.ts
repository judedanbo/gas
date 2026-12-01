/**
 * The seasonal theme's one settings row (`seasonal_theme`, id 1). The public
 * endpoint is cached by its route rule (30 s per pod), so reads come straight
 * from the database.
 */
import { eq } from 'drizzle-orm'
import { getDatabase, schema } from '../database'
import type { SeasonalThemeRow } from '../database/schema'
import { SEASONAL_THEME_ID } from '../../utils/seasonalTheme'
import type { SeasonalThemeInput } from './validation'

/** The settings row, or null before the first save. */
export async function loadSeasonalTheme(): Promise<SeasonalThemeRow | null> {
  const [row] = await getDatabase()
    .select()
    .from(schema.seasonalTheme)
    .where(eq(schema.seasonalTheme.id, SEASONAL_THEME_ID))
    .limit(1)
  return row ?? null
}

/** Write the settings: one upsert of row 1. */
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
    .values({ id: SEASONAL_THEME_ID, ...values })
    .onDuplicateKeyUpdate({ set: values })
}
