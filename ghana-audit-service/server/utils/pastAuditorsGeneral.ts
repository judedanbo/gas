/**
 * Queries behind the Past Auditors-General list — shared by the public page
 * (/api/past-auditors-general) and the admin panel
 * (/api/admin/past-auditors-general), so both show the same order.
 */
import type { MySql2Database } from 'drizzle-orm/mysql2'
import { and, asc, desc, eq, inArray, isNull, sql } from 'drizzle-orm'
import { getDatabase, schema } from '../database'

type Database = MySql2Database<typeof schema>
/** A transaction or the database itself — both can run these writes. */
type Executor = Pick<Database, 'insert' | 'update' | 'delete' | 'select'>

export interface PastAGTranslationFields {
  name: string
  description: string | null
}

export type PastAGRecord = typeof schema.pastAuditorsGeneral.$inferSelect & {
  translations: Record<string, PastAGTranslationFields>
}

export interface PastAGWrite {
  tenureStart: string
  tenureEnd: string
  photo?: string | null
  translations: {
    en: { name: string; description?: string | null }
    ak?: { name?: string | null; description?: string | null }
  }
}

/**
 * Most recent holder first. Years are four-digit strings, so they sort as
 * text; `display_order` only settles entries with identical years.
 */
const PAST_AG_ORDER = [
  desc(schema.pastAuditorsGeneral.tenureEnd),
  desc(schema.pastAuditorsGeneral.tenureStart),
  asc(schema.pastAuditorsGeneral.displayOrder),
  asc(schema.pastAuditorsGeneral.id)
]

async function attachTranslations(
  rows: Array<typeof schema.pastAuditorsGeneral.$inferSelect>
): Promise<PastAGRecord[]> {
  if (rows.length === 0) return []

  const translations = await getDatabase()
    .select()
    .from(schema.pastAGTranslations)
    .where(
      inArray(
        schema.pastAGTranslations.pastAGId,
        rows.map((row) => row.id)
      )
    )

  const byEntry = new Map<number, Record<string, PastAGTranslationFields>>()
  for (const t of translations) {
    const entry = byEntry.get(t.pastAGId) ?? {}
    entry[t.locale] = { name: t.name, description: t.description }
    byEntry.set(t.pastAGId, entry)
  }

  return rows.map((row) => ({ ...row, translations: byEntry.get(row.id) ?? {} }))
}

/** Every entry that has not been deleted, in display order. */
export async function listPastAuditorsGeneral(page?: {
  limit: number
  offset: number
}): Promise<PastAGRecord[]> {
  const query = getDatabase()
    .select()
    .from(schema.pastAuditorsGeneral)
    .where(isNull(schema.pastAuditorsGeneral.deletedAt))
    .orderBy(...PAST_AG_ORDER)

  return attachTranslations(page ? await query.limit(page.limit).offset(page.offset) : await query)
}

export async function countPastAuditorsGeneral(): Promise<number> {
  const [{ count }] = await getDatabase()
    .select({ count: sql<number>`count(*)` })
    .from(schema.pastAuditorsGeneral)
    .where(isNull(schema.pastAuditorsGeneral.deletedAt))
  return Number(count)
}

export async function findPastAuditorGeneral(id: number): Promise<PastAGRecord | null> {
  const rows = await getDatabase()
    .select()
    .from(schema.pastAuditorsGeneral)
    .where(and(eq(schema.pastAuditorsGeneral.id, id), isNull(schema.pastAuditorsGeneral.deletedAt)))
    .limit(1)

  const [record] = await attachTranslations(rows)
  return record ?? null
}

/**
 * Replace an entry's translations. English is always written; Akan only when
 * something was entered for it, and it then borrows the English name if its
 * own was left empty (a person's name rarely differs between the two).
 */
async function writePastAGTranslations(
  tx: Executor,
  id: number,
  translations: PastAGWrite['translations']
): Promise<void> {
  await tx.delete(schema.pastAGTranslations).where(eq(schema.pastAGTranslations.pastAGId, id))

  const rows: Array<typeof schema.pastAGTranslations.$inferInsert> = [
    {
      pastAGId: id,
      locale: 'en',
      name: translations.en.name,
      description: translations.en.description?.trim() || null
    }
  ]

  const ak = translations.ak
  if (ak && (ak.name?.trim() || ak.description?.trim())) {
    rows.push({
      pastAGId: id,
      locale: 'ak',
      name: ak.name?.trim() || translations.en.name,
      description: ak.description?.trim() || null
    })
  }

  await tx.insert(schema.pastAGTranslations).values(rows)
}

/** Insert an entry with its translations; returns the new id. */
export async function insertPastAuditorGeneral(tx: Executor, input: PastAGWrite): Promise<number> {
  const [result] = await tx.insert(schema.pastAuditorsGeneral).values({
    tenureStart: input.tenureStart,
    tenureEnd: input.tenureEnd,
    photo: input.photo || null
  })
  await writePastAGTranslations(tx, result.insertId, input.translations)
  return result.insertId
}

export async function updatePastAuditorGeneral(
  tx: Executor,
  id: number,
  input: PastAGWrite
): Promise<void> {
  await tx
    .update(schema.pastAuditorsGeneral)
    .set({
      tenureStart: input.tenureStart,
      tenureEnd: input.tenureEnd,
      photo: input.photo || null
    })
    .where(eq(schema.pastAuditorsGeneral.id, id))
  await writePastAGTranslations(tx, id, input.translations)
}
