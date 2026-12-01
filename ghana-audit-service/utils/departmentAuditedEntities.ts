/**
 * A department's "Entities Audited" list — shown on its card on
 * /about/departmental-profile and edited at /admin/departments. Shared by the
 * admin form and the server's validation (departmentSchema), so the two use
 * the same limits.
 */

/** The most entities one department can list. */
export const AUDITED_ENTITIES_MAX = 20

/** The longest name an entity can have (the column allows more). */
export const AUDITED_ENTITY_NAME_MAX_LENGTH = 150

/** An audited entity as the API stores and returns it. */
export interface AuditedEntityInput {
  displayOrder: number
  translations: {
    en: { name: string }
    ak?: { name: string }
  }
}

/** One row of the admin form: the name in English and, optionally, Akan. */
export interface AuditedEntityFormItem {
  en: string
  ak: string
}

/** The form rows for a department's stored entities, in the admin's order. */
export function auditedEntitiesToForm(
  entities:
    | Array<{
        id?: number
        displayOrder: number
        translations: { en?: { name: string }; ak?: { name: string } }
      }>
    | undefined
): AuditedEntityFormItem[] {
  return [...(entities ?? [])]
    .sort((a, b) => a.displayOrder - b.displayOrder || (a.id ?? 0) - (b.id ?? 0))
    .map((entity) => ({
      en: entity.translations.en?.name ?? '',
      ak: entity.translations.ak?.name ?? ''
    }))
}

/**
 * The form rows as the API takes them: trimmed, numbered in the order shown,
 * and without Akan where none was entered. Every row is sent, so an error the
 * server returns for `auditedEntities.N` belongs to row N of the form.
 */
export function auditedEntitiesFromForm(items: AuditedEntityFormItem[]): AuditedEntityInput[] {
  return items.map((item, index) => {
    const ak = item.ak.trim()
    return {
      displayOrder: index,
      translations: { en: { name: item.en.trim() }, ...(ak ? { ak: { name: ak } } : {}) }
    }
  })
}

/**
 * The server's errors for the list, by row and language
 * ("auditedEntities.1.translations.ak.name" → { 1: { ak: … } }).
 */
export function auditedEntityErrors(
  errors: Record<string, string>
): Record<number, { en?: string; ak?: string }> {
  const result: Record<number, { en?: string; ak?: string }> = {}
  for (const [key, message] of Object.entries(errors)) {
    const match = /^auditedEntities\.(\d+)\.translations\.(en|ak)\.name$/.exec(key)
    if (!match) continue
    const index = Number(match[1])
    result[index] = { ...result[index], [match[2]]: message }
  }
  return result
}
