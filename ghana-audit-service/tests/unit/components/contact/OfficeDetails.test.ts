import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { computed, ref } from 'vue'
import type { Office } from '~/types'
import OfficeDetails from '~/components/contact/OfficeDetails.vue'
import UiLocationMap from '~/components/ui/LocationMap.vue'

vi.stubGlobal('computed', computed)
vi.stubGlobal('ref', ref)
vi.stubGlobal('useId', () => 'v-1')
vi.stubGlobal('useI18n', () => ({
  t: (key: string, params?: { name?: string }) => (params?.name ? `${key}(${params.name})` : key)
}))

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
  return mount(OfficeDetails, {
    props,
    global: { stubs: { Icon: true }, components: { UiLocationMap } }
  })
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

  it('links to the office on a map when it has a location', () => {
    const wrapper = mountDetails({
      office: office({
        digitalAddress: 'BA-0014-2288',
        postalLines: ['P.O. Box 15'],
        coordinates: { lat: 7.08, lng: -2.33 }
      })
    })
    const labels = rows(wrapper)
    expect(labels[0]).toBe('Address: Bechem, Ahafo Region')
    expect(labels[1]).toBe('Digital address: BA-0014-2288')
    expect(labels[3]).toBe('Postal address: P.O. Box 15')

    // The button and the link say what they are; screen readers also hear which office.
    const row = wrapper.findAll('p')[2]
    expect(row.find('button').text()).toBe('contact.showMap, Bechem District')
    const link = row.find('a')
    expect(link.text()).toBe('contact.viewOnMap, Bechem District contact.opensInNewTab')
    expect(link.attributes('href')).toBe(
      'https://www.google.com/maps/search/?api=1&query=7.08%2C-2.33'
    )
    expect(link.attributes('target')).toBe('_blank')
    expect(link.attributes('rel')).toBe('noopener noreferrer')
    // Other links stay in the page.
    expect(wrapper.findAll('a')[1].attributes('target')).toBeUndefined()
  })

  it('loads the embedded map only when asked, and hides it again', async () => {
    const wrapper = mountDetails({ office: office({ coordinates: { lat: 7.08, lng: -2.33 } }) })
    const button = wrapper.find('button')
    const panel = wrapper.find(`#${button.attributes('aria-controls')}`)
    expect(button.attributes('aria-expanded')).toBe('false')
    expect(panel.attributes('hidden')).toBeDefined()
    expect(wrapper.find('iframe').exists()).toBe(false)

    await button.trigger('click')
    expect(button.attributes('aria-expanded')).toBe('true')
    expect(button.text()).toBe('contact.hideMap, Bechem District')
    expect(panel.attributes('hidden')).toBeUndefined()
    const iframe = panel.find('iframe')
    expect(new URL(iframe.attributes('src')!).searchParams.get('marker')).toBe('7.08,-2.33')
    expect(iframe.attributes('title')).toBe('contact.mapTitle(Bechem District)')

    await button.trigger('click')
    expect(button.attributes('aria-expanded')).toBe('false')
    expect(wrapper.find('iframe').exists()).toBe(false)
  })

  it('has no map link or map without a location', () => {
    const wrapper = mountDetails({ office: office() })
    expect(wrapper.html()).not.toContain('google.com/maps')
    expect(wrapper.find('button').exists()).toBe(false)
    expect(wrapper.find('[hidden]').exists()).toBe(false)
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
