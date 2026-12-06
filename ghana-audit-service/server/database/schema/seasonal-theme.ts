import {
  mysqlTable,
  int,
  varchar,
  datetime,
  json,
  boolean,
  uniqueIndex
} from 'drizzle-orm/mysql-core'
import { sql } from 'drizzle-orm'
import { users } from './users'
// Type-only, so it disappears at runtime: the migrator image copies schema/ but
// not utils/seasonalTheme.ts (see the Dockerfile's migrator stage).
import type { SeasonalEffects } from '../../../utils/seasonalTheme'

/**
 * Seasonal theme — festive decorations on the public site (Christmas, the
 * website launch). One row per theme, at a fixed id (SEASONAL_THEME_IDS:
 * christmas 1, launch 2) and unique on `theme`, managed at
 * /admin/seasonal-theme, read by the public site through /api/seasonal-theme.
 * No row means that theme is off: it is written on its first save, and
 * nothing is seeded. When several are live, visitors see the highest priority.
 *
 * Live when `is_enabled` and now is within [starts_at, ends_at) — GMT, a null
 * bound open-ended (utils/seasonalTheme.ts). `theme` is a key of
 * SEASONAL_THEMES and `effects` is JSON, so a new theme needs no migration.
 */
export const seasonalTheme = mysqlTable(
  'seasonal_theme',
  {
    id: int('id').primaryKey(),
    isEnabled: boolean('is_enabled').notNull().default(false),
    theme: varchar('theme', { length: 40 }).notNull().default('christmas'),
    startsAt: datetime('starts_at'),
    endsAt: datetime('ends_at'),
    effects: json('effects').$type<SeasonalEffects>().notNull(),
    // At most SEASONAL_GREETING_MAX_LENGTH (80) characters are accepted.
    greetingEn: varchar('greeting_en', { length: 120 }),
    greetingAk: varchar('greeting_ak', { length: 120 }),
    greetingLinkUrl: varchar('greeting_link_url', { length: 500 }),
    updatedBy: int('updated_by').references(() => users.id, { onDelete: 'set null' }),
    updatedAt: datetime('updated_at')
      .notNull()
      .default(sql`CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP`)
  },
  (table) => [uniqueIndex('idx_seasonal_theme_theme').on(table.theme)]
)

// Type exports
export type SeasonalThemeRow = typeof seasonalTheme.$inferSelect
export type NewSeasonalThemeRow = typeof seasonalTheme.$inferInsert
