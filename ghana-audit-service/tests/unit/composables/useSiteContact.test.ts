import { describe, it, expect, vi, beforeEach } from 'vitest'
import { computed, ref, type Ref } from 'vue'
import { SITE_CONTACT_KEY, useSiteContact } from '~/composables/useSiteContact'
import { defaultSiteContact, type SiteContactResponse } from '~/utils/officeContact'

/**
 * The footer and the "Get In Touch" section of /contact show the head office
 * managed at /admin/offices. The built-in details are only a safety net for
 * when no head office can be read.
 */
const response = ref<SiteContactResponse | undefined>({ contact: null })
const locale = ref('en')
const config = { contactEmail: 'info@audit.gov.gh' } as Record<string, string>
const useFetchMock = vi.fn(
  (
    _url: string,
    _options: { query: Ref<Record<string, string>>; key: string; dedupe: string }
  ) => ({
    data: response
  })
)

vi.stubGlobal('computed', computed)
vi.stubGlobal('useRuntimeConfig', () => ({ public: config }))
vi.stubGlobal('useI18n', () => ({ locale }))
vi.stubGlobal('useFetch', useFetchMock)

const HEAD_OFFICE = {
  phones: [{ display: '0302 000 111', href: 'tel:0302000111' }],
  emails: [
    { display: 'head@audit.gov.gh', href: 'mailto:head@audit.gov.gh' },
    { display: 'pr@audit.gov.gh', href: 'mailto:pr@audit.gov.gh' }
  ],
  addressLines: ['1 New Road', 'Accra'],
  digitalAddress: '',
  postalLines: [],
  workingHours: ['Monday - Friday: 9:00 AM - 4:00 PM'],
  workingHoursNote: ''
}

describe('useSiteContact', () => {
  beforeEach(() => {
    response.value = { contact: null }
    locale.value = 'en'
    config.contactEmail = 'info@audit.gov.gh'
    for (const key of Object.keys(config)) if (key.startsWith('social')) config[key] = ''
  })

  it('shows the head office exactly as it was entered', () => {
    response.value = { contact: HEAD_OFFICE }
    const { contact } = useSiteContact()
    expect(contact.value).toEqual(HEAD_OFFICE)
    // Nothing is filled in from the built-in details: empty stays empty.
    expect(contact.value.postalLines).toEqual([])
    expect(contact.value.digitalAddress).toBe('')
  })

  it('falls back to the built-in details when there is no head office', () => {
    const { contact } = useSiteContact()
    expect(contact.value).toEqual(defaultSiteContact())
  })

  it('falls back to the built-in details when the request fails', () => {
    response.value = undefined
    const { contact } = useSiteContact()
    expect(contact.value).toEqual(defaultSiteContact())
  })

  it('uses the configured email in the built-in details', () => {
    config.contactEmail = 'hello@example.gov.gh'
    const { contact } = useSiteContact()
    expect(contact.value.emails).toEqual([
      { display: 'hello@example.gov.gh', href: 'mailto:hello@example.gov.gh' }
    ])
    expect(contact.value.phones).toEqual(defaultSiteContact().phones)
  })

  it('follows the head office when it changes', () => {
    const { contact } = useSiteContact()
    expect(contact.value.phones).toHaveLength(2)
    response.value = { contact: HEAD_OFFICE }
    expect(contact.value.phones).toEqual(HEAD_OFFICE.phones)
  })

  it('gives the first phone number and email address for places with room for one', () => {
    response.value = { contact: HEAD_OFFICE }
    const { primaryPhone, primaryEmail } = useSiteContact()
    expect(primaryPhone.value).toEqual({ display: '0302 000 111', href: 'tel:0302000111' })
    expect(primaryEmail.value).toEqual({
      display: 'head@audit.gov.gh',
      href: 'mailto:head@audit.gov.gh'
    })
  })

  it('gives no phone number or email address when the head office has none', () => {
    response.value = { contact: { ...HEAD_OFFICE, phones: [], emails: [] } }
    const { primaryPhone, primaryEmail } = useSiteContact()
    // Null, not the built-in details: the office is there, it just has none.
    expect(primaryPhone.value).toBeNull()
    expect(primaryEmail.value).toBeNull()
  })

  it('gives the built-in number and address when there is no head office', () => {
    const { primaryPhone, primaryEmail } = useSiteContact()
    expect(primaryPhone.value).toEqual(defaultSiteContact().phones[0])
    expect(primaryEmail.value?.display).toBe('info@audit.gov.gh')
  })

  it('asks once per render, in the language of the page', () => {
    useSiteContact()
    const [url, options] = useFetchMock.mock.calls.at(-1)!
    expect(url).toBe('/api/site-contact')
    expect(options.key).toBe(SITE_CONTACT_KEY)
    expect(options.dedupe).toBe('defer')
    expect(options.query.value).toEqual({})
    locale.value = 'ak'
    expect(options.query.value).toEqual({ locale: 'ak' })
    locale.value = 'ee'
    expect(options.query.value).toEqual({})
  })

  it('lists only the social profiles that are configured', () => {
    config.socialFacebookUrl = 'https://www.facebook.com/example'
    config.socialYoutubeUrl = 'https://www.youtube.com/@example'
    const { socialLinks } = useSiteContact()
    expect(socialLinks.value.map((link) => link.name)).toEqual(['Facebook', 'YouTube'])
  })
})
