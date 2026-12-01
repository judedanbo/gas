import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { computed } from 'vue'
import type { Office } from '~/types'
import OfficeDetails from '~/components/contact/OfficeDetails.vue'

vi.stubGlobal('computed', computed)

function office(overrides: Partial<Office> = {}): Office {
  return {
    id: '3',
    name: 'Bechem District',
    type: 'District Office',
    typeSlug: 'district-office',
    region: 'Ahafo',
    address: 'Bechem, Ahafo Region',
    addressLines: ['Bechem, Ahafo Region'],
    postalLines: [],
    workingHours: [],
    phones: ['0277 435 555'],
    emails: ['info@audit.gov.gh'],
    phone: '0277 435 555',
    email: 'info@audit.gov.gh',
    ...overrides
  }
}

function mountDetails(props: { office: Office; compact?: boolean }) {
  return mount(OfficeDetails, { props, global: { stubs: { Icon: true } } })
}

const rows = (wrapper: ReturnType<typeof mountDetails>) =>
  wrapper.findAll('p').map((row) => row.text().replace(/\s+/g, ' '))

describe('ContactOfficeDetails', () => {
  it('shows an office with one phone and email as before', () => {
    const wrapper = mountDetails({ office: office() })
    expect(rows(wrapper)).toEqual([
      'Address: Bechem, Ahafo Region',
      'Phone: 0277 435 555',
      'Email: info@audit.gov.gh'
    ])
    expect(wrapper.find('a').attributes('href')).toBe('mailto:info@audit.gov.gh')
  })

  it('lists every phone number, email and detail the office has', () => {
    const wrapper = mountDetails({
      office: office({
        address: 'No. 12 Starlets 91 Road, Accra, Ghana',
        digitalAddress: 'GA-110-8787',
        postalLines: ['P.O. Box MB 96', 'Accra, Ghana'],
        workingHours: ['Monday - Friday: 8:00 AM - 5:00 PM'],
        workingHoursNote: 'Closed on weekends and public holidays',
        phones: ['+233 (302) 664929', '+233 (302) 664928'],
        emails: ['info@audit.gov.gh', 'pr@audit.gov.gh']
      })
    })
    expect(rows(wrapper)).toEqual([
      'Address: No. 12 Starlets 91 Road, Accra, Ghana',
      'Digital address: GA-110-8787',
      'Postal address: P.O. Box MB 96, Accra, Ghana',
      // One line per entry and the note last, separated by line breaks.
      'Working hours: Monday - Friday: 8:00 AM - 5:00 PMClosed on weekends and public holidays',
      'Phone: +233 (302) 664929',
      'Phone: +233 (302) 664928',
      'Email: info@audit.gov.gh',
      'Email: pr@audit.gov.gh'
    ])
    expect(wrapper.findAll('a').map((link) => link.attributes('href'))).toEqual([
      'mailto:info@audit.gov.gh',
      'mailto:pr@audit.gov.gh'
    ])
    expect(wrapper.findAll('p')[3].findAll('br')).toHaveLength(1)
  })

  it('leaves out what the office has not been given', () => {
    const wrapper = mountDetails({
      office: office({ address: '', addressLines: [], phones: [], emails: [] }),
      compact: true
    })
    expect(wrapper.findAll('p')).toHaveLength(0)
  })

  it('names each detail for screen readers, since the icons are decorative', () => {
    const wrapper = mountDetails({ office: office(), compact: true })
    expect(wrapper.findAll('.sr-only').map((label) => label.text())).toEqual([
      'Address:',
      'Phone:',
      'Email:'
    ])
    for (const icon of wrapper.findAll('icon-stub')) {
      expect(icon.attributes('aria-hidden')).toBe('true')
    }
  })
})
