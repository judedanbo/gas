import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, it, expect } from 'vitest'
import { officeSchema } from '~/server/utils/validation'
import {
  groupOfficeTranslations,
  officeContactValues,
  officeEmails,
  officePhones,
  toAdminOffice,
  type StoredOffice
} from '~/server/utils/offices'
import { transformOffice, transformSiteContact } from '~/server/utils/transformOffice'
import { headOfficeContactSql } from '~/server/database/seeds/data/head-office-contact'
import { HEAD_OFFICE_CONTACT_DEFAULTS, defaultSiteContact } from '~/utils/officeContact'

const NOW = new Date('2026-12-01T10:00:00Z')

function office(overrides: Partial<StoredOffice> = {}): StoredOffice {
  return {
    id: 1,
    slug: 'head-office',
    typeId: 1,
    parentId: null,
    region: 'Greater Accra',
    phones: ['+233 (302) 664929', '+233 (302) 664928'],
    emails: ['info@audit.gov.gh'],
    phone: '+233 (302) 664929',
    email: 'info@audit.gov.gh',
    digitalAddress: 'GA-110-8787',
    latitude: null,
    longitude: null,
    displayOrder: 0,
    createdAt: NOW,
    updatedAt: NOW,
    deletedAt: null,
    translations: {
      en: {
        name: 'Head Office',
        address: 'No. 12 Starlets 91 Road\nOpposite African Union\nAccra, Ghana',
        postalAddress: 'P.O. Box MB 96\nAccra, Ghana',
        workingHours: 'Monday - Friday: 8:00 AM - 5:00 PM',
        workingHoursNote: 'Closed on weekends and public holidays'
      }
    },
    ...overrides
  }
}

describe('officePhones / officeEmails', () => {
  it('are the stored lists', () => {
    expect(officePhones(office())).toEqual(['+233 (302) 664929', '+233 (302) 664928'])
    expect(officeEmails(office())).toEqual(['info@audit.gov.gh'])
  })

  // Offices saved before the lists existed, or written by something that only
  // knows the single columns (the sector seed, a `drizzle-kit push` database).
  it('fall back to the single phone / email when there is no list yet', () => {
    const legacy = office({ phones: null, emails: null, phone: ' 0277 435 555 ' })
    expect(officePhones(legacy)).toEqual(['0277 435 555'])
    expect(officeEmails(legacy)).toEqual(['info@audit.gov.gh'])
    expect(officePhones(office({ phones: null, phone: null }))).toEqual([])
  })

  it('treat an empty list as "none", whatever the single column says', () => {
    expect(officePhones(office({ phones: [] }))).toEqual([])
    expect(officeEmails(office({ emails: [] }))).toEqual([])
  })
})

describe('officeContactValues', () => {
  it('stores the cleaned lists and their first entries', () => {
    expect(
      officeContactValues({
        phones: [' 0302 664929 ', '0302 664928', '0302 664929'],
        emails: ['info@audit.gov.gh', 'pr@audit.gov.gh'],
        digitalAddress: ' GA-110-8787 '
      })
    ).toEqual({
      phones: ['0302 664929', '0302 664928'],
      emails: ['info@audit.gov.gh', 'pr@audit.gov.gh'],
      phone: '0302 664929',
      email: 'info@audit.gov.gh',
      digitalAddress: 'GA-110-8787'
    })
  })

  it('clears what the form emptied', () => {
    expect(officeContactValues({ phones: [], emails: [], digitalAddress: '' }, office())).toEqual({
      phones: [],
      emails: [],
      phone: null,
      email: null,
      digitalAddress: null
    })
  })

  // A form loaded before these fields existed sends none of them.
  it('keeps what is stored when a request leaves a field out', () => {
    expect(officeContactValues({}, office())).toEqual({
      phones: ['+233 (302) 664929', '+233 (302) 664928'],
      emails: ['info@audit.gov.gh'],
      phone: '+233 (302) 664929',
      email: 'info@audit.gov.gh',
      digitalAddress: 'GA-110-8787'
    })
  })

  it('starts a new office with nothing', () => {
    expect(officeContactValues({})).toEqual({
      phones: [],
      emails: [],
      phone: null,
      email: null,
      digitalAddress: null
    })
  })
})

describe('groupOfficeTranslations', () => {
  it('groups rows by office and language', () => {
    const grouped = groupOfficeTranslations([
      {
        id: 1,
        officeId: 7,
        locale: 'en',
        name: 'Ahafo Regional Office',
        address: 'Goaso',
        postalAddress: null,
        workingHours: null,
        workingHoursNote: null
      },
      {
        id: 2,
        officeId: 7,
        locale: 'ak',
        name: '',
        address: '',
        postalAddress: 'P.O. Box 1',
        workingHours: null,
        workingHoursNote: null
      }
    ])
    expect(grouped.get(7)?.en?.name).toBe('Ahafo Regional Office')
    expect(grouped.get(7)?.ak?.postalAddress).toBe('P.O. Box 1')
    expect(grouped.get(8)).toBeUndefined()
  })
})

describe('toAdminOffice', () => {
  it('returns the lists and numeric coordinates', () => {
    const stored = office({ phones: null, latitude: '5.56000000', longitude: '-0.19690000' })
    const admin = toAdminOffice(stored, stored.translations)
    expect(admin.phones).toEqual(['+233 (302) 664929'])
    expect(admin.emails).toEqual(['info@audit.gov.gh'])
    expect(admin.latitude).toBe(5.56)
    expect(admin.longitude).toBe(-0.1969)
    expect(admin.translations.en?.postalAddress).toBe('P.O. Box MB 96\nAccra, Ghana')
  })
})

describe('transformOffice', () => {
  it('lists every phone, email and line of the office', () => {
    expect(transformOffice({ ...office(), typeName: 'Head Office' })).toEqual({
      id: '1',
      name: 'Head Office',
      type: 'Head Office',
      typeSlug: '',
      region: 'Greater Accra',
      address: 'No. 12 Starlets 91 Road, Opposite African Union, Accra, Ghana',
      addressLines: ['No. 12 Starlets 91 Road', 'Opposite African Union', 'Accra, Ghana'],
      digitalAddress: 'GA-110-8787',
      postalLines: ['P.O. Box MB 96', 'Accra, Ghana'],
      workingHours: ['Monday - Friday: 8:00 AM - 5:00 PM'],
      workingHoursNote: 'Closed on weekends and public holidays',
      phones: ['+233 (302) 664929', '+233 (302) 664928'],
      emails: ['info@audit.gov.gh'],
      phone: '+233 (302) 664929',
      email: 'info@audit.gov.gh',
      coordinates: undefined
    })
  })

  it('keeps a plain office as it was', () => {
    const plain = transformOffice({
      ...office({
        id: 3,
        phones: null,
        emails: null,
        phone: '0277 435 555',
        digitalAddress: null,
        latitude: '7.08000000',
        longitude: '-2.33000000',
        translations: {
          en: {
            name: 'Bechem District',
            address: 'Bechem, Ahafo Region',
            postalAddress: null,
            workingHours: null,
            workingHoursNote: null
          }
        }
      }),
      typeName: 'District Office'
    })
    expect(plain).toMatchObject({
      id: '3',
      name: 'Bechem District',
      address: 'Bechem, Ahafo Region',
      phone: '0277 435 555',
      phones: ['0277 435 555'],
      email: 'info@audit.gov.gh',
      postalLines: [],
      workingHours: [],
      coordinates: { lat: 7.08, lng: -2.33 }
    })
    expect(plain.digitalAddress).toBeUndefined()
    expect(plain.workingHoursNote).toBeUndefined()
  })

  it('places an office on the prime meridian, but not one with half a location', () => {
    const tema = office({ latitude: '5.66980000', longitude: '0.00000000' })
    expect(transformOffice(tema).coordinates).toEqual({ lat: 5.6698, lng: 0 })
    expect(transformOffice(office({ latitude: '5.66980000' })).coordinates).toBeUndefined()
  })

  it('shows English for whatever Akan leaves empty', () => {
    const translated = office({
      translations: {
        ...office().translations,
        ak: {
          name: 'Adwumayɛbea Ti',
          address: '',
          postalAddress: null,
          workingHours: 'Dwoada - Fiada: 8:00 - 5:00',
          workingHoursNote: null
        }
      }
    })
    const ak = transformOffice(translated, 'ak')
    expect(ak.name).toBe('Adwumayɛbea Ti')
    expect(ak.addressLines).toEqual([
      'No. 12 Starlets 91 Road',
      'Opposite African Union',
      'Accra, Ghana'
    ])
    expect(ak.workingHours).toEqual(['Dwoada - Fiada: 8:00 - 5:00'])
    expect(ak.workingHoursNote).toBe('Closed on weekends and public holidays')
    expect(transformOffice(translated, 'en').name).toBe('Head Office')
  })

  it('names an office with no text at all', () => {
    expect(transformOffice(office({ translations: {} })).name).toBe('Unknown Office')
  })
})

describe('transformSiteContact', () => {
  it('is the head office as the contact page and footer show it', () => {
    expect(transformSiteContact(office())).toEqual(defaultSiteContact())
    expect(transformSiteContact(office()).coordinates).toBeUndefined()
  })

  it('carries the head office location for the "View on map" link', () => {
    const contact = transformSiteContact(
      office({ latitude: '5.56000000', longitude: '-0.19690000' })
    )
    expect(contact.coordinates).toEqual({ lat: 5.56, lng: -0.1969 })
    expect(transformSiteContact(office({ latitude: '5.56000000' })).coordinates).toBeUndefined()
  })

  it('leaves out what the head office has not been given', () => {
    const contact = transformSiteContact(
      office({
        phones: [],
        emails: ['info@audit.gov.gh', 'pr@audit.gov.gh'],
        digitalAddress: null,
        translations: {
          en: {
            name: 'Head Office',
            address: 'Accra',
            postalAddress: null,
            workingHours: null,
            workingHoursNote: null
          }
        }
      })
    )
    expect(contact.phones).toEqual([])
    expect(contact.emails.map((email) => email.display)).toEqual([
      'info@audit.gov.gh',
      'pr@audit.gov.gh'
    ])
    expect(contact.addressLines).toEqual(['Accra'])
    expect(contact.digitalAddress).toBe('')
    expect(contact.postalLines).toEqual([])
    expect(contact.workingHours).toEqual([])
    expect(contact.workingHoursNote).toBe('')
  })
})

describe('officeSchema', () => {
  const minimal = {
    slug: 'head-office',
    typeId: 1,
    region: 'Greater Accra',
    translations: { en: { name: 'Head Office' } }
  }

  it('accepts the details migration 0020 gives the head office', () => {
    const d = HEAD_OFFICE_CONTACT_DEFAULTS
    const parsed = officeSchema.safeParse({
      ...minimal,
      phones: d.phones,
      emails: d.emails,
      digitalAddress: d.digitalAddress,
      translations: {
        en: {
          name: 'Head Office',
          address: d.address,
          postalAddress: d.postalAddress,
          workingHours: d.workingHours,
          workingHoursNote: d.workingHoursNote
        }
      }
    })
    expect(parsed.success ? null : parsed.error.issues).toBeNull()
  })

  it('leaves the contact fields undefined when a request omits them', () => {
    const parsed = officeSchema.parse(minimal)
    expect(parsed.phones).toBeUndefined()
    expect(parsed.emails).toBeUndefined()
    expect(parsed.digitalAddress).toBeUndefined()
    expect(parsed.translations.en.postalAddress).toBeUndefined()
    // The single-value fields of the old form are not part of the contract.
    expect(officeSchema.parse({ ...minimal, phone: '0302 664929' })).not.toHaveProperty('phone')
  })

  it('points at the entry that is wrong', () => {
    const parsed = officeSchema.safeParse({
      ...minimal,
      phones: ['+233 (302) 664929', 'front desk'],
      emails: ['info@audit.gov.gh', 'not-an-email', '']
    })
    expect(parsed.success).toBe(false)
    const paths = parsed.success ? [] : parsed.error.issues.map((issue) => issue.path.join('.'))
    expect(paths).toContain('phones.1')
    expect(paths).toContain('emails.1')
    expect(paths).toContain('emails.2')
    expect(paths).not.toContain('phones.0')
    expect(paths).not.toContain('emails.0')
  })

  it('keeps 0, which is a real coordinate, and reads an emptied field as none', () => {
    const parsed = officeSchema.parse({ ...minimal, latitude: '5.6698', longitude: 0 })
    expect(parsed.latitude).toBe(5.6698)
    expect(parsed.longitude).toBe(0)
    const emptied = officeSchema.parse({ ...minimal, latitude: '', longitude: null })
    expect(emptied.latitude).toBeNull()
    expect(emptied.longitude).toBeNull()
    expect(officeSchema.parse(minimal).latitude).toBeUndefined()
  })

  it('refuses coordinates out of range', () => {
    expect(officeSchema.safeParse({ ...minimal, latitude: 91 }).success).toBe(false)
    expect(officeSchema.safeParse({ ...minimal, longitude: -181 }).success).toBe(false)
    expect(officeSchema.safeParse({ ...minimal, latitude: 'north' }).success).toBe(false)
  })

  it('limits how many entries an office can have', () => {
    const parsed = officeSchema.safeParse({
      ...minimal,
      phones: Array.from({ length: 11 }, (_, i) => `0302 6649${String(i).padStart(2, '0')}`)
    })
    expect(parsed.success).toBe(false)
  })

  it('lets Akan hold only some of the text', () => {
    const parsed = officeSchema.parse({
      ...minimal,
      translations: {
        en: { name: 'Head Office' },
        ak: { name: '', address: '', postalAddress: 'P.O. Box MB 96', workingHours: '' }
      }
    })
    expect(parsed.translations.ak).toEqual({ postalAddress: 'P.O. Box MB 96' })
    expect(
      officeSchema.parse({
        ...minimal,
        translations: { en: { name: 'Head Office' }, ak: { name: '', address: '' } }
      }).translations.ak
    ).toBeUndefined()
  })
})

describe('migration 0020', () => {
  const migration = readFileSync(
    resolve(process.cwd(), 'server/database/migrations/0020_office_contact_details.sql'),
    'utf8'
  )

  it('writes the built-in details into the head office', () => {
    expect(migration).toContain(headOfficeContactSql())
  })

  it('carries every detail of the old contact page', () => {
    const d = HEAD_OFFICE_CONTACT_DEFAULTS
    const values = [
      ...d.phones,
      ...d.emails,
      d.digitalAddress,
      ...d.address.split('\n'),
      ...d.postalAddress.split('\n'),
      d.workingHours,
      d.workingHoursNote
    ]
    for (const value of values) expect(migration).toContain(`'${value}'`)
  })

  it('adds the columns before filling them', () => {
    const firstData = migration.indexOf('UPDATE `offices`')
    for (const column of ['phones', 'emails', 'digital_address']) {
      const added = migration.indexOf(`ALTER TABLE \`offices\` ADD \`${column}\``)
      expect(added).toBeGreaterThanOrEqual(0)
      expect(added).toBeLessThan(firstData)
    }
    for (const column of ['postal_address', 'working_hours', 'working_hours_note']) {
      expect(migration).toContain(`ALTER TABLE \`office_translations\` ADD \`${column}\``)
    }
  })
})
