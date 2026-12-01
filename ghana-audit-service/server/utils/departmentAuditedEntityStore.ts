import type { Connection } from 'mysql2/promise'
import { inArray } from 'drizzle-orm'
import { getDatabase, schema } from '../database'
import type { DepartmentInput } from './validation'

/** An audited entity as stored, with its names by language. */
export interface StoredAuditedEntity {
  id: number
  displayOrder: number
  translations: Record<string, { name: string }>
}

/**
 * The "Entities Audited" of these departments, by department id, in the
 * admin's order. A department without any has no entry.
 */
export async function loadAuditedEntities(
  departmentIds: number[]
): Promise<Map<number, StoredAuditedEntity[]>> {
  const result = new Map<number, StoredAuditedEntity[]>()
  if (departmentIds.length === 0) return result

  const db = getDatabase()
  const entities = await db
    .select()
    .from(schema.departmentAuditedEntities)
    .where(inArray(schema.departmentAuditedEntities.departmentId, departmentIds))
  if (entities.length === 0) return result

  const translations = await db
    .select()
    .from(schema.departmentAuditedEntityTranslations)
    .where(
      inArray(
        schema.departmentAuditedEntityTranslations.entityId,
        entities.map((e) => e.id)
      )
    )

  const namesByEntity = new Map<number, Record<string, { name: string }>>()
  for (const t of translations) {
    const entry = namesByEntity.get(t.entityId) ?? {}
    entry[t.locale] = { name: t.name }
    namesByEntity.set(t.entityId, entry)
  }

  const sorted = [...entities].sort((a, b) => a.displayOrder - b.displayOrder || a.id - b.id)
  for (const e of sorted) {
    const list = result.get(e.departmentId) ?? []
    list.push({
      id: e.id,
      displayOrder: e.displayOrder,
      translations: namesByEntity.get(e.id) ?? {}
    })
    result.set(e.departmentId, list)
  }
  return result
}

/**
 * Replaces a department's audited entities with `entities`, on the caller's
 * connection so it is part of the same transaction as the rest of the save.
 * The translations go with their entities (ON DELETE CASCADE).
 */
export async function replaceAuditedEntities(
  connection: Pick<Connection, 'execute'>,
  departmentId: number,
  entities: NonNullable<DepartmentInput['auditedEntities']>
): Promise<void> {
  await connection.execute(`DELETE FROM department_audited_entities WHERE department_id = ?`, [
    departmentId
  ])

  for (const entity of entities) {
    const [result] = await connection.execute(
      `INSERT INTO department_audited_entities (department_id, display_order) VALUES (?, ?)`,
      [departmentId, entity.displayOrder]
    )
    const entityId = (result as { insertId: number }).insertId

    for (const [locale, translation] of Object.entries(entity.translations)) {
      if (!translation) continue
      await connection.execute(
        `INSERT INTO department_audited_entity_translations (entity_id, locale, name) VALUES (?, ?, ?)`,
        [entityId, locale, translation.name]
      )
    }
  }
}
