import type { Department } from '~/types'
import { and, asc, inArray, isNull } from 'drizzle-orm'
import { getDatabase, schema } from '../database'
import {
  departmentLocale,
  transformDepartments,
  type DepartmentWithData
} from '../utils/transformDepartment'
import { safeError } from '../utils/errors'
import { loadAuditedEntities } from '../utils/departmentAuditedEntityStore'

/**
 * The departments managed at /admin/departments, in display order — the
 * Departmental Profile page. `?locale=ak` returns Akan text where it has been
 * entered.
 *
 * Not route-rule cached (like /api/site-stats): the page that reads it is
 * page-cached, and a second cache here would only delay admin edits further.
 */
export default defineEventHandler(async (event): Promise<Department[]> => {
  const locale = departmentLocale(getQuery(event).locale)

  try {
    const db = getDatabase()

    const departments = await db
      .select()
      .from(schema.departments)
      .where(isNull(schema.departments.deletedAt))
      .orderBy(asc(schema.departments.displayOrder), asc(schema.departments.id))

    if (departments.length === 0) return []

    const departmentIds = departments.map((d) => d.id)
    const headIds = [...new Set(departments.flatMap((d) => (d.headId ? [d.headId] : [])))]

    const [translations, functions, heads, auditedEntitiesByDepartment] = await Promise.all([
      db
        .select()
        .from(schema.departmentTranslations)
        .where(inArray(schema.departmentTranslations.departmentId, departmentIds)),
      db
        .select()
        .from(schema.departmentFunctions)
        .where(inArray(schema.departmentFunctions.departmentId, departmentIds)),
      headIds.length > 0
        ? db
            .select({ id: schema.teamMembers.id })
            .from(schema.teamMembers)
            .where(
              and(inArray(schema.teamMembers.id, headIds), isNull(schema.teamMembers.deletedAt))
            )
        : [],
      loadAuditedEntities(departmentIds)
    ])

    const functionIds = functions.map((f) => f.id)
    const activeHeadIds = heads.map((h) => h.id)

    const [functionTranslations, headTranslations] = await Promise.all([
      functionIds.length > 0
        ? db
            .select()
            .from(schema.departmentFunctionTranslations)
            .where(inArray(schema.departmentFunctionTranslations.functionId, functionIds))
        : [],
      activeHeadIds.length > 0
        ? db
            .select()
            .from(schema.teamMemberTranslations)
            .where(inArray(schema.teamMemberTranslations.teamMemberId, activeHeadIds))
        : []
    ])

    const translationsByDepartment = new Map<number, DepartmentWithData['translations']>()
    for (const t of translations) {
      const entry = translationsByDepartment.get(t.departmentId) ?? {}
      entry[t.locale] = { name: t.name, description: t.description }
      translationsByDepartment.set(t.departmentId, entry)
    }

    const translationsByFunction = new Map<number, Record<string, { description: string }>>()
    for (const t of functionTranslations) {
      const entry = translationsByFunction.get(t.functionId) ?? {}
      entry[t.locale] = { description: t.description }
      translationsByFunction.set(t.functionId, entry)
    }

    const functionsByDepartment = new Map<number, DepartmentWithData['functions']>()
    for (const f of functions) {
      const entry = functionsByDepartment.get(f.departmentId) ?? []
      entry.push({
        id: f.id,
        displayOrder: f.displayOrder,
        translations: translationsByFunction.get(f.id) ?? {}
      })
      functionsByDepartment.set(f.departmentId, entry)
    }

    const translationsByHead = new Map<number, Record<string, { name: string; position: string }>>()
    for (const t of headTranslations) {
      const entry = translationsByHead.get(t.teamMemberId) ?? {}
      entry[t.locale] = { name: t.name, position: t.position }
      translationsByHead.set(t.teamMemberId, entry)
    }

    const withData: DepartmentWithData[] = departments.map((d) => {
      const headTranslation = d.headId ? translationsByHead.get(d.headId) : undefined
      return {
        id: d.id,
        slug: d.slug,
        displayOrder: d.displayOrder,
        translations: translationsByDepartment.get(d.id) ?? {},
        functions: functionsByDepartment.get(d.id) ?? [],
        auditedEntities: auditedEntitiesByDepartment.get(d.id) ?? [],
        head:
          d.headId && headTranslation ? { id: d.headId, translations: headTranslation } : undefined
      }
    })

    return transformDepartments(withData, locale)
  } catch (error) {
    throw safeError('api:departments', error)
  }
})
