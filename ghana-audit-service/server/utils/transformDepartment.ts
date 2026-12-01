import type { Department } from '~/types'
import { htmlToPlainText } from '~/utils/htmlToPlainText'

export type DepartmentLocale = 'en' | 'ak'

/** `?locale=` of a departments request: Akan when asked for, English otherwise. */
export function departmentLocale(value: unknown): DepartmentLocale {
  return value === 'ak' ? 'ak' : 'en'
}

/** A department row with everything the admin form stores for it. */
export interface DepartmentWithData {
  id: number
  slug: string
  displayOrder: number
  translations: Record<string, { name: string; description: string | null }>
  functions: Array<{
    id: number
    displayOrder: number
    translations: Record<string, { description: string }>
  }>
  auditedEntities: Array<{
    id: number
    displayOrder: number
    translations: Record<string, { name: string }>
  }>
  head?: {
    id: number
    translations: Record<string, { name: string; position: string }>
  }
}

/**
 * The rich-text editor saves an emptied field as markup with no text
 * (`<p></p>`), which must count as "not entered".
 */
function richText(html: string | null | undefined): string {
  return html && htmlToPlainText(html) ? html : ''
}

/**
 * A department in the public API format. Akan falls back to English field by
 * field, so a department translated only in part still reads complete.
 */
export function transformDepartment(
  department: DepartmentWithData,
  locale: DepartmentLocale = 'en'
): Department {
  const en = department.translations.en
  const localized = department.translations[locale]

  const functions = [...department.functions]
    .sort((a, b) => a.displayOrder - b.displayOrder || a.id - b.id)
    .map((fn) =>
      (fn.translations[locale]?.description || fn.translations.en?.description || '').trim()
    )
    .filter((description) => description.length > 0)

  const auditedEntities = [...department.auditedEntities]
    .sort((a, b) => a.displayOrder - b.displayOrder || a.id - b.id)
    .map((entity) =>
      (entity.translations[locale]?.name?.trim() || entity.translations.en?.name || '').trim()
    )
    .filter((name) => name.length > 0)

  const headEn = department.head?.translations.en
  const headLocalized = department.head?.translations[locale]
  const headName = headLocalized?.name || headEn?.name

  return {
    id: String(department.id),
    slug: department.slug,
    name: localized?.name || en?.name || '',
    description: richText(localized?.description) || richText(en?.description),
    head:
      department.head && headName
        ? {
            id: String(department.head.id),
            name: headName,
            position: headLocalized?.position || headEn?.position || ''
          }
        : undefined,
    functions,
    auditedEntities,
    order: department.displayOrder
  }
}

/** Departments in the public API format, leaving out any without a name. */
export function transformDepartments(
  departments: DepartmentWithData[],
  locale: DepartmentLocale = 'en'
): Department[] {
  return departments
    .map((department) => transformDepartment(department, locale))
    .filter((department) => department.name.length > 0)
}
