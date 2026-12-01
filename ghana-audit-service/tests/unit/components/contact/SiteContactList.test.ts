import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { computed, ref } from 'vue'
import SiteContactList from '~/components/contact/SiteContactList.vue'
import type { SiteContact } from '~/utils/officeContact'

/**
 * The "contact us" list on /accessibility, /privacy-policy and /terms shows
 * the head office managed at /admin/offices, not details of its own.
 */
const HEAD_OFFICE: SiteContact = {
  phones: [
    { display: '0302 000 111', href: 'tel:0302000111' },
    { display: '+233 20 000 2222', href: 'tel:+233200002222' }
  ],
  emails: [{ display: 'head@audit.gov.gh', href: 'mailto:head@audit.gov.gh' }],
  addressLines: ['1 New Road', 'Ridge', 'Accra'],
  digitalAddress: 'GA-000-0000',
  postalLines: ['P.O. Box 1'],
  workingHours: [],
  workingHoursNote: ''
}

const contact = ref<SiteContact>(HEAD_OFFICE)

vi.stubGlobal('computed', computed)
vi.stubGlobal('useSiteContact', () => ({ contact }))
vi.stubGlobal('useLocalePath', () => (path: string) => `/ak${path}`)

function mountList() {
  return mount(SiteContactList, {
    global: {
      mocks: { $t: (key: string) => key },
      stubs: { NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' } }
    }
  })
}

const rows = (wrapper: ReturnType<typeof mountList>) =>
  wrapper.findAll('li').map((row) => row.text().replace(/\s+/g, ' '))

describe('ContactSiteContactList', () => {
  beforeEach(() => {
    contact.value = HEAD_OFFICE
  })

  it("lists the head office's email addresses, phone numbers and address", () => {
    const wrapper = mountList()
    expect(rows(wrapper)).toEqual([
      'Email: head@audit.gov.gh',
      'Phone: 0302 000 111, +233 20 000 2222',
      'Address: 1 New Road, Ridge, Accra'
    ])
    expect(wrapper.findAll('a').map((link) => link.attributes('href'))).toEqual([
      'mailto:head@audit.gov.gh',
      'tel:0302000111',
      'tel:+233200002222'
    ])
  })

  it('has no row for a detail the head office leaves empty', () => {
    contact.value = { ...HEAD_OFFICE, phones: [], addressLines: [] }
    expect(rows(mountList())).toEqual(['Email: head@audit.gov.gh'])
  })

  it('follows the head office when it changes', async () => {
    const wrapper = mountList()
    contact.value = {
      ...HEAD_OFFICE,
      phones: [{ display: '0302 999 999', href: 'tel:0302999999' }],
      emails: []
    }
    await wrapper.vm.$nextTick()
    expect(rows(wrapper)).toEqual(['Phone: 0302 999 999', 'Address: 1 New Road, Ridge, Accra'])
  })

  it('points at the contact page when there is nothing to list', () => {
    contact.value = { ...HEAD_OFFICE, phones: [], emails: [], addressLines: [] }
    const wrapper = mountList()
    expect(rows(wrapper)).toEqual(['contact.title'])
    expect(wrapper.find('a').attributes('href')).toBe('/ak/contact')
  })

  it('does not offer the contact page while there is a detail to show', () => {
    expect(mountList().text()).not.toContain('contact.title')
  })
})
