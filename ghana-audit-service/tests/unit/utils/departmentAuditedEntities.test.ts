import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, it, expect } from 'vitest'
import {
  AUDITED_ENTITIES_MAX,
  AUDITED_ENTITY_NAME_MAX_LENGTH,
  auditedEntitiesFromForm,
  auditedEntitiesToForm,
  auditedEntityErrors
} from '~/utils/departmentAuditedEntities'
import { collectZodErrors, departmentSchema } from '~/server/utils/validation'
import {
  DEPARTMENT_AUDITED_ENTITIES,
  auditedEntitiesForSlug,
  departmentAuditedEntitiesSql
} from '~/server/database/seeds/data/department-audited-entities'

// A department's "Entities Audited" list is edited at /admin/departments and
// shown on /about/departmental-profile. It used to be hard-coded in that page.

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
  it('start from the stored entities in the admin’s order', () => {
    expect(
      auditedEntitiesToForm([
        { id: 5, displayOrder: 1, translations: { en: { name: 'Agencies' } } },
        {
          id: 4,
          displayOrder: 0,
          translations: { en: { name: 'Ministries' }, ak: { name: 'Asoɛfie' } }
        }
      ])
    ).toEqual([
      { en: 'Ministries', ak: 'Asoɛfie' },
      { en: 'Agencies', ak: '' }
    ])
    expect(auditedEntitiesToForm(undefined)).toEqual([])
  })

  it('are saved trimmed, numbered as shown and without an empty Akan name', () => {
    expect(
      auditedEntitiesFromForm([
        { en: ' Ministries ', ak: ' Asoɛfie ' },
        { en: 'Agencies', ak: '   ' }
      ])
    ).toEqual([
      { displayOrder: 0, translations: { en: { name: 'Ministries' }, ak: { name: 'Asoɛfie' } } },
      { displayOrder: 1, translations: { en: { name: 'Agencies' } } }
    ])
  })

  it('keep every row, so the server’s errors line up with the form', () => {
    expect(
      auditedEntitiesFromForm([
        { en: '', ak: '' },
        { en: 'Agencies', ak: '' }
      ])
    ).toHaveLength(2)
  })

  it('take the server’s errors by row and language', () => {
    expect(
      auditedEntityErrors({
        'auditedEntities.0.translations.en.name': 'Required',
        'auditedEntities.2.translations.ak.name': 'Too long',
        'auditedEntities.2.translations.en.name': 'Too short',
        auditedEntities: 'Too many',
        'translations.en.name': 'Required'
      })
    ).toEqual({ 0: { en: 'Required' }, 2: { en: 'Too short', ak: 'Too long' } })
  })
})

describe('departmentSchema — auditedEntities', () => {
  it('keeps the stored list when a request leaves it out', () => {
    const parsed = departmentSchema.parse(department)
    expect(parsed.auditedEntities).toBeUndefined()
  })

  it('takes an empty list, which clears it', () => {
    expect(departmentSchema.parse({ ...department, auditedEntities: [] }).auditedEntities).toEqual(
      []
    )
  })

  it('takes English names with or without Akan', () => {
    const parsed = departmentSchema.parse({
      ...department,
      auditedEntities: auditedEntitiesFromForm([
        { en: 'Ministries', ak: 'Asoɛfie' },
        { en: 'Agencies', ak: '' }
      ])
    })
    expect(parsed.auditedEntities).toEqual([
      { displayOrder: 0, translations: { en: { name: 'Ministries' }, ak: { name: 'Asoɛfie' } } },
      { displayOrder: 1, translations: { en: { name: 'Agencies' }, ak: undefined } }
    ])
  })

  it('needs an English name for every entity', () => {
    expect(
      errorsOf({
        ...department,
        auditedEntities: [
          { displayOrder: 0, translations: { en: { name: 'Ministries' } } },
          { displayOrder: 1, translations: { en: { name: '   ' }, ak: { name: 'Asoɛfie' } } }
        ]
      })
    ).toHaveProperty(['auditedEntities.1.translations.en.name'])
  })

  it('limits how long a name and the list can be', () => {
    const long = 'x'.repeat(AUDITED_ENTITY_NAME_MAX_LENGTH + 1)
    expect(
      errorsOf({
        ...department,
        auditedEntities: [{ displayOrder: 0, translations: { en: { name: long } } }]
      })
    ).toHaveProperty(['auditedEntities.0.translations.en.name'])

    const tooMany = Array.from({ length: AUDITED_ENTITIES_MAX + 1 }, (_, i) => ({
      displayOrder: i,
      translations: { en: { name: `Entity ${i}` } }
    }))
    expect(errorsOf({ ...department, auditedEntities: tooMany })).toHaveProperty([
      'auditedEntities'
    ])
  })
})

describe('the lists the page used to hard-code', () => {
  it('are found by slug, with or without "-department" on the end', () => {
    expect(auditedEntitiesForSlug('commercial-audit')).toEqual(
      DEPARTMENT_AUDITED_ENTITIES['commercial-audit']
    )
    expect(auditedEntitiesForSlug('commercial-audit-department')).toEqual(
      DEPARTMENT_AUDITED_ENTITIES['commercial-audit']
    )
    expect(auditedEntitiesForSlug('finance-admin-hr')).toEqual([])
  })

  it('fit what the admin form accepts', () => {
    for (const [slug, names] of Object.entries(DEPARTMENT_AUDITED_ENTITIES)) {
      const result = departmentSchema.safeParse({
        ...department,
        slug,
        auditedEntities: auditedEntitiesFromForm(names.map((en) => ({ en, ak: '' })))
      })
      expect(result.success, slug).toBe(true)
    }
  })
})

describe('migration 0021', () => {
  const migration = readFileSync(
    resolve(process.cwd(), 'server/database/migrations/0021_department_audited_entities.sql'),
    'utf8'
  )

  it('copies the lists the page showed into the departments', () => {
    expect(migration).toContain(departmentAuditedEntitiesSql())
  })

  it('carries every name of every list', () => {
    for (const names of Object.values(DEPARTMENT_AUDITED_ENTITIES)) {
      for (const name of names) expect(migration).toContain(`'${name}'`)
    }
  })

  it('leaves alone a department that already has entities, or is deleted', () => {
    const inserts = departmentAuditedEntitiesSql()
      .split('--> statement-breakpoint\n')
      .filter((sql) => sql.startsWith('INSERT INTO `department_audited_entities`'))
    expect(inserts).toHaveLength(Object.keys(DEPARTMENT_AUDITED_ENTITIES).length)
    for (const sql of inserts) {
      expect(sql).toContain('d.`deleted_at` IS NULL')
      expect(sql).toContain('NOT EXISTS (SELECT 1 FROM `department_audited_entities` e')
    }
  })
})
