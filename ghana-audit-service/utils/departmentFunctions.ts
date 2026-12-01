/**
 * A department's "Key Functions" — shown on its card on
 * /about/departmental-profile and edited at /admin/departments. Shared by the
 * admin form and the server's validation (departmentSchema), so the two use
 * the same limit.
 */

/** The longest a function's description can be. */
export const DEPARTMENT_FUNCTION_MAX_LENGTH = 500

/** A function as the API takes it. */
export interface DepartmentFunctionInput {
  displayOrder: number
  translations: {
    en: { description: string }
    ak?: { description: string }
  }
}

/** One row of the admin form: the description in English and, optionally, Akan. */
export interface DepartmentFunctionFormItem {
  en: string
  ak: string
}

/**
 * The form rows for a department's stored functions, in the order the public
 * page shows them (display order, then id).
 */
export function departmentFunctionsToForm(
  functions:
    | Array<{
        id?: number
        displayOrder: number
        translations: { en?: { description: string }; ak?: { description: string } }
      }>
    | undefined
): DepartmentFunctionFormItem[] {
  return [...(functions ?? [])]
    .sort((a, b) => a.displayOrder - b.displayOrder || (a.id ?? 0) - (b.id ?? 0))
    .map((func) => ({
      en: func.translations.en?.description ?? '',
      ak: func.translations.ak?.description ?? ''
    }))
}

/**
 * The form rows as the API takes them: trimmed, numbered in the order shown,
 * and without Akan where none was entered. Every row is sent — the PUT handler
 * replaces the whole list — so an error the server returns for `functions.N`
 * belongs to row N of the form.
 */
export function departmentFunctionsFromForm(
  items: DepartmentFunctionFormItem[]
): DepartmentFunctionInput[] {
  return items.map((item, index) => {
    const ak = item.ak.trim()
    return {
      displayOrder: index,
      translations: {
        en: { description: item.en.trim() },
        ...(ak ? { ak: { description: ak } } : {})
      }
    }
  })
}

/**
 * The server's errors for the list, by row and language
 * ("functions.1.translations.ak.description" → { 1: { ak: … } }).
 */
export function departmentFunctionErrors(
  errors: Record<string, string>
): Record<number, { en?: string; ak?: string }> {
  const result: Record<number, { en?: string; ak?: string }> = {}
  for (const [key, message] of Object.entries(errors)) {
    const match = /^functions\.(\d+)\.translations\.(en|ak)\.description$/.exec(key)
    if (!match) continue
    const index = Number(match[1])
    result[index] = { ...result[index], [match[2]]: message }
  }
  return result
}
