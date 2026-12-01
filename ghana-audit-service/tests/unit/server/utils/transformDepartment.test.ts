import { describe, it, expect } from 'vitest'
import {
  departmentLocale,
  transformDepartment,
  transformDepartments,
  type DepartmentWithData
} from '../../../../server/utils/transformDepartment'

/**
 * The Departmental Profile page shows what /admin/departments stores, so the
 * public shape has to carry every field of that form: name, description,
 * functions and entities audited (in the admin's order), head and display
 * order.
 */
function department(overrides: Partial<DepartmentWithData> = {}): DepartmentWithData {
  return {
    id: 2,
    slug: 'commercial-audit',
    displayOrder: 1,
    translations: {
      en: { name: 'Commercial Audit Department', description: '<p>Audits public boards.</p>' }
    },
    functions: [],
    auditedEntities: [],
    ...overrides
  }
}

describe('departmentLocale', () => {
  it('is Akan only when asked for', () => {
    expect(departmentLocale('ak')).toBe('ak')
    expect(departmentLocale('en')).toBe('en')
    expect(departmentLocale('ee')).toBe('en')
    expect(departmentLocale(undefined)).toBe('en')
    expect(departmentLocale(['ak'])).toBe('en')
  })
})

describe('transformDepartment', () => {
  it('returns what the admin form holds', () => {
    expect(
      transformDepartment(
        department({
          functions: [
            {
              id: 11,
              displayOrder: 0,
              translations: { en: { description: 'Bank of Ghana audits' } }
            }
          ],
          auditedEntities: [
            { id: 21, displayOrder: 0, translations: { en: { name: 'Statutory Boards' } } }
          ],
          head: { id: 7, translations: { en: { name: 'Ama Mensah', position: 'Director' } } }
        })
      )
    ).toEqual({
      id: '2',
      slug: 'commercial-audit',
      name: 'Commercial Audit Department',
      description: '<p>Audits public boards.</p>',
      head: { id: '7', name: 'Ama Mensah', position: 'Director' },
      functions: ['Bank of Ghana audits'],
      auditedEntities: ['Statutory Boards'],
      order: 1
    })
  })

  it('lists functions in the order set in the admin, not the order stored', () => {
    const result = transformDepartment(
      department({
        functions: [
          { id: 3, displayOrder: 2, translations: { en: { description: 'Third' } } },
          { id: 1, displayOrder: 0, translations: { en: { description: 'First' } } },
          { id: 2, displayOrder: 1, translations: { en: { description: 'Second' } } }
        ]
      })
    )
    expect(result.functions).toEqual(['First', 'Second', 'Third'])
  })

  it('leaves out a function with no text', () => {
    const result = transformDepartment(
      department({
        functions: [
          { id: 1, displayOrder: 0, translations: {} },
          { id: 2, displayOrder: 1, translations: { en: { description: '  ' } } },
          { id: 3, displayOrder: 2, translations: { en: { description: 'Kept' } } }
        ]
      })
    )
    expect(result.functions).toEqual(['Kept'])
  })

  it('lists entities audited in the order set in the admin, not the order stored', () => {
    const result = transformDepartment(
      department({
        auditedEntities: [
          { id: 3, displayOrder: 2, translations: { en: { name: 'State Enterprises' } } },
          { id: 1, displayOrder: 0, translations: { en: { name: 'Statutory Boards' } } },
          { id: 2, displayOrder: 1, translations: { en: { name: 'Public Corporations' } } }
        ]
      })
    )
    expect(result.auditedEntities).toEqual([
      'Statutory Boards',
      'Public Corporations',
      'State Enterprises'
    ])
  })

  it('leaves out an entity with no name', () => {
    const result = transformDepartment(
      department({
        auditedEntities: [
          { id: 1, displayOrder: 0, translations: {} },
          { id: 2, displayOrder: 1, translations: { en: { name: '  ' } } },
          { id: 3, displayOrder: 2, translations: { en: { name: ' Kept ' } } }
        ]
      })
    )
    expect(result.auditedEntities).toEqual(['Kept'])
  })

  it('names an entity in Akan where it was entered and in English otherwise', () => {
    const result = transformDepartment(
      department({
        auditedEntities: [
          {
            id: 1,
            displayOrder: 0,
            translations: { en: { name: 'Ministries' }, ak: { name: 'Asoɛfie' } }
          },
          { id: 2, displayOrder: 1, translations: { en: { name: 'Agencies' } } },
          {
            id: 3,
            displayOrder: 2,
            translations: { en: { name: 'Departments' }, ak: { name: ' ' } }
          }
        ]
      }),
      'ak'
    )
    expect(result.auditedEntities).toEqual(['Asoɛfie', 'Agencies', 'Departments'])
    // English visitors never see the Akan names.
    expect(
      transformDepartment(
        department({
          auditedEntities: [
            {
              id: 1,
              displayOrder: 0,
              translations: { en: { name: 'Ministries' }, ak: { name: 'Asoɛfie' } }
            }
          ]
        })
      ).auditedEntities
    ).toEqual(['Ministries'])
  })

  it('uses Akan where it was entered and English for the rest', () => {
    const result = transformDepartment(
      department({
        translations: {
          en: { name: 'Commercial Audit Department', description: '<p>English text.</p>' },
          ak: { name: 'Aguadi Nhwehwɛmu', description: null }
        },
        functions: [
          {
            id: 1,
            displayOrder: 0,
            translations: { en: { description: 'English one' }, ak: { description: 'Akan baako' } }
          },
          { id: 2, displayOrder: 1, translations: { en: { description: 'English two' } } }
        ]
      }),
      'ak'
    )
    expect(result.name).toBe('Aguadi Nhwehwɛmu')
    expect(result.description).toBe('<p>English text.</p>')
    expect(result.functions).toEqual(['Akan baako', 'English two'])
  })

  it('shows English when Akan was not entered at all', () => {
    const result = transformDepartment(department(), 'ak')
    expect(result.name).toBe('Commercial Audit Department')
    expect(result.description).toBe('<p>Audits public boards.</p>')
  })

  it('treats a description the editor left as empty markup as not entered', () => {
    expect(
      transformDepartment(
        department({ translations: { en: { name: 'Commercial Audit', description: '<p></p>' } } })
      ).description
    ).toBe('')

    // An emptied Akan description falls back to the English one.
    expect(
      transformDepartment(
        department({
          translations: {
            en: { name: 'Commercial Audit', description: '<p>English text.</p>' },
            ak: { name: 'Aguadi', description: '<p> </p>' }
          }
        }),
        'ak'
      ).description
    ).toBe('<p>English text.</p>')
  })

  it('keeps a plain-text description as it is', () => {
    const result = transformDepartment(
      department({
        translations: { en: { name: 'Commercial Audit', description: 'Audits boards & banks.' } }
      })
    )
    expect(result.description).toBe('Audits boards & banks.')
  })

  it('has no head when none is set', () => {
    expect(transformDepartment(department()).head).toBeUndefined()
  })

  it('has no head when the chosen member has no name', () => {
    expect(
      transformDepartment(department({ head: { id: 7, translations: {} } })).head
    ).toBeUndefined()
  })
})

describe('transformDepartments', () => {
  it('keeps the order given and drops a department without a name', () => {
    const result = transformDepartments([
      department({ id: 1, slug: 'first' }),
      department({ id: 2, slug: 'unnamed', translations: {} }),
      department({ id: 3, slug: 'third' })
    ])
    expect(result.map((d) => d.slug)).toEqual(['first', 'third'])
  })
})
