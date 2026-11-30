import {
  mysqlTable,
  int,
  varchar,
  datetime,
  json,
  mysqlEnum,
  uniqueIndex
} from 'drizzle-orm/mysql-core'
import { sql } from 'drizzle-orm'
import { users } from './users'

/**
 * Admin-edited text of public pages whose layout is fixed in code: one row per
 * page and language, the text as a JSON document whose shape belongs to the
 * page (e.g. utils/theServicePage.ts for `the-service`, edited at
 * /admin/the-service).
 *
 * A page with no row shows its built-in text, so nothing has to be seeded and
 * "reset to defaults" is a delete. English is always present once a page has
 * been saved; another language is stored only when something was entered.
 */
export const pageContent = mysqlTable(
  'page_content',
  {
    id: int('id').primaryKey().autoincrement(),
    pageKey: varchar('page_key', { length: 60 }).notNull(),
    locale: mysqlEnum('locale', ['en', 'ak']).notNull(),
    content: json('content').notNull(),
    updatedAt: datetime('updated_at')
      .notNull()
      .default(sql`CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP`),
    updatedBy: int('updated_by').references(() => users.id, { onDelete: 'set null' })
  },
  (table) => [uniqueIndex('idx_page_content_page_locale').on(table.pageKey, table.locale)]
)

// Type exports
export type PageContentRow = typeof pageContent.$inferSelect
export type NewPageContentRow = typeof pageContent.$inferInsert
