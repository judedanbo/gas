import { describe, it, expect, vi, beforeEach } from 'vitest'
import { computed, ref } from 'vue'
import { useSchemaOrg } from '~/composables/useSchemaOrg'
import type { SiteContact } from '~/utils/officeContact'

/**
 * The organisation's structured data on the home page gives the head
 * office's address, phone and email (/admin/offices), so search engines are
 * told what the rest of the site shows.
 */
const HEAD_OFFICE: SiteContact = {
  phones: [
    { display: '+233 (302) 000 111', href: 'tel:+233302000111' },
    { display: '0302 000 222', href: 'tel:0302000222' }
  ],
  emails: [
    { display: 'head@audit.gov.gh', href: 'mailto:head@audit.gov.gh' },
    { display: 'pr@audit.gov.gh', href: 'mailto:pr@audit.gov.gh' }
  ],
  addressLines: ['1 New Road', 'Ridge', 'Accra'],
  digitalAddress: 'GA-000-0000',
  postalLines: ['P.O. Box 1'],
  workingHours: [],
  workingHoursNote: ''
}

const contact = ref<SiteContact>(HEAD_OFFICE)

vi.stubGlobal('computed', computed)
vi.stubGlobal('useRuntimeConfig', () => ({ public: { siteUrl: 'https://audit.gov.gh' } }))
vi.stubGlobal('useSiteLanguages', () => ({ languages: ref([{ code: 'en' }]) }))
vi.stubGlobal('useSiteContact', () => ({
  contact,
  primaryPhone: computed(() => contact.value.phones[0] ?? null),
  primaryEmail: computed(() => contact.value.emails[0] ?? null)
}))

describe('getOrganizationSchema', () => {
  beforeEach(() => {
    contact.value = HEAD_OFFICE
  })

  it("gives the head office's address, first phone number and first email", () => {
    const schema = useSchemaOrg().getOrganizationSchema()
    expect(schema.address).toEqual({
      '@type': 'PostalAddress',
      streetAddress: '1 New Road, Ridge, Accra',
      addressCountry: 'GH'
    })
    expect(schema.contactPoint).toEqual({
      '@type': 'ContactPoint',
      telephone: '+233302000111',
      contactType: 'customer service',
      email: 'head@audit.gov.gh',
      availableLanguage: ['en', 'ak']
    })
  })

  it('follows the head office when it is read again', () => {
    const { getOrganizationSchema } = useSchemaOrg()
    const schema = computed(() => getOrganizationSchema())
    expect(schema.value.contactPoint?.telephone).toBe('+233302000111')
    contact.value = {
      ...HEAD_OFFICE,
      phones: [{ display: '0302 999 999', href: 'tel:0302999999' }],
      addressLines: ['2 Other Road']
    }
    expect(schema.value.contactPoint?.telephone).toBe('0302999999')
    expect(schema.value.address?.streetAddress).toBe('2 Other Road')
  })

  it('leaves out the address when the head office has none', () => {
    contact.value = { ...HEAD_OFFICE, addressLines: [] }
    const schema = useSchemaOrg().getOrganizationSchema()
    expect(schema).not.toHaveProperty('address')
    expect(schema.contactPoint?.telephone).toBe('+233302000111')
  })

  it('leaves out whichever of phone and email the head office lacks', () => {
    contact.value = { ...HEAD_OFFICE, phones: [] }
    expect(useSchemaOrg().getOrganizationSchema().contactPoint).toEqual({
      '@type': 'ContactPoint',
      contactType: 'customer service',
      email: 'head@audit.gov.gh',
      availableLanguage: ['en', 'ak']
    })

    contact.value = { ...HEAD_OFFICE, emails: [] }
    expect(useSchemaOrg().getOrganizationSchema().contactPoint).toEqual({
      '@type': 'ContactPoint',
      telephone: '+233302000111',
      contactType: 'customer service',
      availableLanguage: ['en', 'ak']
    })
  })

  it('has no contact point when the head office has neither', () => {
    contact.value = { ...HEAD_OFFICE, phones: [], emails: [] }
    const schema = useSchemaOrg().getOrganizationSchema()
    expect(schema).not.toHaveProperty('contactPoint')
    // The organisation itself is still described.
    expect(schema.name).toBe('Ghana Audit Service')
    expect(schema['@id']).toBe('https://audit.gov.gh/#organization')
  })
})
