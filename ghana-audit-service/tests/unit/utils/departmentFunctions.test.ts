import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, it, expect } from 'vitest'
import {
  DEPARTMENT_FUNCTION_MAX_LENGTH,
  departmentFunctionErrors,
  departmentFunctionsFromForm,
  departmentFunctionsToForm
} from '~/utils/departmentFunctions'
import { collectZodErrors, departmentSchema } from '~/server/utils/validation'

// A department's "Key Functions" are edited at /admin/departments with
// <AdminFormAdminTranslatedList> (one row per function, English + Akan) and
// sent to the API as { displayOrder, translations: { en, ak? } }.

const department = {
  slug: 'central-government-audit',
  displayOrder: 0,
  translations: { en: { name: 'Central Government Audit Department' } }
}

function errorsOf(body: unknown): Record<string, string> {
  const result = departmentSchema.safeParse(body)
  return result.success ? {} : collectZodErrors(result.error)
}

describe('admin form rows', () => {
  it('start from the stored functions in the order the public page shows them', () => {
    expect(
      departmentFunctionsToForm([
        { id: 7, displayOrder: 1, translations: { en: { description: 'Report to Parliament' } } },
        {
          id: 9,
          displayOrder: 0,
          translations: {
            en: { description: 'Audit public accounts' },
            ak: { description: 'Hwɛ ɔman no akontaa' }
          }
        },
        // Same display order as the first: the lower id comes first.
        { id: 3, displayOrder: 1, translations: { en: { description: 'Advise on controls' } } }
      ])
    ).toEqual([
      { en: 'Audit public accounts', ak: 'Hwɛ ɔman no akontaa' },
      { en: 'Advise on controls', ak: '' },
      { en: 'Report to Parliament', ak: '' }
    ])
  })

  it('start empty for a department with no functions, or a translation missing', () => {
    expect(departmentFunctionsToForm(undefined)).toEqual([])
    expect(departmentFunctionsToForm([])).toEqual([])
    expect(
      departmentFunctionsToForm([
        { displayOrder: 0, translations: { ak: { description: 'Akan only' } } }
      ])
    ).toEqual([{ en: '', ak: 'Akan only' }])
  })

  it('are saved trimmed, numbered as shown and without an empty Akan description', () => {
    expect(
      departmentFunctionsFromForm([
        { en: ' Audit public accounts ', ak: ' Hwɛ ɔman no akontaa ' },
        { en: 'Report to Parliament', ak: '   ' }
      ])
    ).toEqual([
      {
        displayOrder: 0,
        translations: {
          en: { description: 'Audit public accounts' },
          ak: { description: 'Hwɛ ɔman no akontaa' }
        }
      },
      { displayOrder: 1, translations: { en: { description: 'Report to Parliament' } } }
    ])
  })

  it('keep every row, so the server’s errors line up with the form', () => {
    expect(
      departmentFunctionsFromForm([
        { en: '', ak: '' },
        { en: 'Report to Parliament', ak: '' }
      ])
    ).toHaveLength(2)
    expect(departmentFunctionsFromForm([])).toEqual([])
  })

  it('come back unchanged from what they were saved as', () => {
    const rows = [
      { en: 'Audit public accounts', ak: 'Hwɛ ɔman no akontaa' },
      { en: 'Report to Parliament', ak: '' }
    ]
    expect(departmentFunctionsToForm(departmentFunctionsFromForm(rows))).toEqual(rows)
  })

  it('take the server’s errors by row and language', () => {
    expect(
      departmentFunctionErrors({
        'functions.0.translations.en.description': 'Required',
        'functions.2.translations.ak.description': 'Too long',
        'functions.2.translations.en.description': 'Too short',
        functions: 'Expected array',
        'auditedEntities.0.translations.en.name': 'Required',
        'translations.en.description': 'Not a function'
      })
    ).toEqual({ 0: { en: 'Required' }, 2: { en: 'Too short', ak: 'Too long' } })
    expect(departmentFunctionErrors({})).toEqual({})
  })
})

describe('departmentSchema — functions', () => {
  it('takes English descriptions with or without Akan', () => {
    const parsed = departmentSchema.parse({
      ...department,
      functions: departmentFunctionsFromForm([
        { en: 'Audit public accounts', ak: 'Hwɛ ɔman no akontaa' },
        { en: 'Report to Parliament', ak: '' }
      ])
    })
    expect(parsed.functions).toEqual([
      {
        displayOrder: 0,
        translations: {
          en: { description: 'Audit public accounts' },
          ak: { description: 'Hwɛ ɔman no akontaa' }
        }
      },
      {
        displayOrder: 1,
        translations: { en: { description: 'Report to Parliament' }, ak: undefined }
      }
    ])
  })

  it('takes an empty list, which the update replaces the stored functions with', () => {
    expect(
      departmentSchema.parse({ ...department, functions: departmentFunctionsFromForm([]) })
        .functions
    ).toEqual([])
  })

  it('reports a blank English description against its row', () => {
    const errors = errorsOf({
      ...department,
      functions: departmentFunctionsFromForm([
        { en: 'Audit public accounts', ak: '' },
        { en: '   ', ak: 'Hwɛ ɔman no akontaa' }
      ])
    })
    expect(Object.keys(departmentFunctionErrors(errors))).toEqual(['1'])
    expect(departmentFunctionErrors(errors)[1].en).toBeTruthy()
  })

  it('limits a description to the length the form allows, in either language', () => {
    const atLimit = 'x'.repeat(DEPARTMENT_FUNCTION_MAX_LENGTH)
    const overLimit = 'x'.repeat(DEPARTMENT_FUNCTION_MAX_LENGTH + 1)

    expect(
      errorsOf({
        ...department,
        functions: departmentFunctionsFromForm([{ en: atLimit, ak: atLimit }])
      })
    ).toEqual({})

    const errors = errorsOf({
      ...department,
      functions: departmentFunctionsFromForm([
        { en: 'Audit public accounts', ak: '' },
        { en: overLimit, ak: overLimit }
      ])
    })
    expect(departmentFunctionErrors(errors)).toEqual({
      1: { en: expect.any(String), ak: expect.any(String) }
    })
  })
})

describe('the admin department pages', () => {
  const pages = ['pages/admin/departments/create.vue', 'pages/admin/departments/[id]/edit.vue']

  it.each(pages)('%s edits the functions with the accessible list editor', (page) => {
    const source = readFileSync(resolve(process.cwd(), page), 'utf8')
    const list = /<AdminFormAdminTranslatedList\s[^>]*v-model="functions"[^>]*\/>/.exec(source)
    expect(list, 'no <AdminFormAdminTranslatedList v-model="functions">').not.toBeNull()
    expect(list![0]).toContain('label="Key Functions"')
    expect(list![0]).toContain('item-label="Function"')
    expect(list![0]).toContain(':max-length="DEPARTMENT_FUNCTION_MAX_LENGTH"')
    expect(list![0]).toContain(':errors="departmentFunctionErrors(errors)"')
    // Always sent, so the update replaces the stored list, as before.
    expect(source).toContain('functions: departmentFunctionsFromForm(functions.value)')
    expect(source).not.toMatch(/\b(addFunction|removeFunction|moveFunction)\b/)
  })
})
