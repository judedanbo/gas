import {
  mysqlTable,
  int,
  varchar,
  datetime,
  text,
  json,
  decimal,
  mysqlEnum,
  index,
  uniqueIndex,
  type AnyMySqlColumn
} from 'drizzle-orm/mysql-core'
import { sql } from 'drizzle-orm'

/**
 * Office types table - Classifies offices (Head Office, Regional, District, Section, Branch)
 */
export const officeTypes = mysqlTable('office_types', {
  id: int('id').primaryKey().autoincrement(),
  slug: varchar('slug', { length: 50 }).notNull().unique(),
  name: varchar('name', { length: 100 }).notNull(),
  displayOrder: int('display_order').notNull().default(0),
  createdAt: datetime('created_at')
    .notNull()
    .default(sql`(CURRENT_TIMESTAMP)`),
  updatedAt: datetime('updated_at')
    .notNull()
    .default(sql`CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP`)
})

/**
 * Offices table - All office locations across Ghana, managed at /admin/offices.
 *
 * The first office of type "head-office" (display order, then id) supplies the
 * "Get In Touch" section of /contact and the footer's contact block — see
 * server/utils/offices.ts and utils/officeContact.ts.
 */
export const offices = mysqlTable(
  'offices',
  {
    id: int('id').primaryKey().autoincrement(),
    slug: varchar('slug', { length: 255 }).notNull().unique(),
    typeId: int('type_id')
      .notNull()
      .references(() => officeTypes.id),
    parentId: int('parent_id').references((): AnyMySqlColumn => offices.id, {
      onDelete: 'set null'
    }),
    region: varchar('region', { length: 100 }).notNull(),
    // Every phone number and email address of the office, in display order.
    // NULL means "never entered in this form": readers then fall back to the
    // single-value columns below (officePhones() / officeEmails()).
    phones: json('phones').$type<string[]>(),
    emails: json('emails').$type<string[]>(),
    // The first entry of the lists above. Written on every save so anything
    // still reading one phone/email per office keeps working; read `phones`
    // and `emails` instead.
    phone: varchar('phone', { length: 50 }),
    email: varchar('email', { length: 255 }),
    // GhanaPost GPS address, e.g. GA-110-8787.
    digitalAddress: varchar('digital_address', { length: 50 }),
    latitude: decimal('latitude', { precision: 10, scale: 8 }),
    longitude: decimal('longitude', { precision: 11, scale: 8 }),
    displayOrder: int('display_order').notNull().default(0),
    createdAt: datetime('created_at')
      .notNull()
      .default(sql`(CURRENT_TIMESTAMP)`),
    updatedAt: datetime('updated_at')
      .notNull()
      .default(sql`CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP`),
    deletedAt: datetime('deleted_at')
  },
  (table) => [
    index('idx_offices_slug').on(table.slug),
    index('idx_offices_region').on(table.region),
    index('idx_offices_type_id').on(table.typeId),
    index('idx_offices_parent_id').on(table.parentId)
  ]
)

/**
 * Office translations table. English is required; anything Akan leaves empty
 * shows the English. `address` is the physical address; it, the postal
 * address and the working hours are multi-line text, one entry per line.
 */
export const officeTranslations = mysqlTable(
  'office_translations',
  {
    id: int('id').primaryKey().autoincrement(),
    officeId: int('office_id')
      .notNull()
      .references(() => offices.id, { onDelete: 'cascade' }),
    locale: mysqlEnum('locale', ['en', 'ak']).notNull(),
    name: varchar('name', { length: 255 }).notNull(),
    address: text('address').notNull(),
    postalAddress: text('postal_address'),
    workingHours: text('working_hours'),
    // Shown under the hours in smaller text ("Closed on weekends …").
    workingHoursNote: varchar('working_hours_note', { length: 255 })
  },
  (table) => [
    uniqueIndex('idx_office_locale').on(table.officeId, table.locale),
    index('idx_office_translations_locale').on(table.locale)
  ]
)

// Type exports
export type OfficeType = typeof officeTypes.$inferSelect
export type NewOfficeType = typeof officeTypes.$inferInsert
export type Office = typeof offices.$inferSelect
export type NewOffice = typeof offices.$inferInsert
export type OfficeTranslation = typeof officeTranslations.$inferSelect
export type NewOfficeTranslation = typeof officeTranslations.$inferInsert
