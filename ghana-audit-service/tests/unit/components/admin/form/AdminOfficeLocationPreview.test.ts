import { afterEach, describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import AdminOfficeLocationPreview from '~/components/admin/form/AdminOfficeLocationPreview.vue'
import UiLocationMap from '~/components/ui/LocationMap.vue'

// The components rely on Nuxt auto-imports; provide them as globals.
vi.stubGlobal('ref', ref)
vi.stubGlobal('computed', computed)
vi.stubGlobal('watch', watch)
vi.stubGlobal('onBeforeUnmount', onBeforeUnmount)

function mountPreview(latitude: string, longitude: string) {
  return mount(AdminOfficeLocationPreview, {
    props: { latitude, longitude },
    global: { components: { UiLocationMap } }
  })
}

const mapSrc = (wrapper: ReturnType<typeof mountPreview>) =>
  new URL(wrapper.find('iframe').attributes('src')!)

describe('AdminOfficeLocationPreview', () => {
  afterEach(() => vi.useRealTimers())

  it('shows nothing until a location is entered', () => {
    const wrapper = mountPreview('', '')
    expect(wrapper.text()).toBe('')
    expect(wrapper.find('iframe').exists()).toBe(false)
  })

  it('asks for the other number when only one is entered', () => {
    expect(mountPreview('5.56', '').text()).toBe(
      'Enter both latitude and longitude to show the office on a map.'
    )
    expect(mountPreview('', '-0.1969').find('iframe').exists()).toBe(false)
  })

  it('shows the point on the embedded OpenStreetMap map visitors see', () => {
    const wrapper = mountPreview('5.56', '-0.1969')
    const iframe = wrapper.find('iframe')
    expect(mapSrc(wrapper).origin).toBe('https://www.openstreetmap.org')
    expect(mapSrc(wrapper).searchParams.get('marker')).toBe('5.56,-0.1969')
    expect(iframe.attributes('title')).toBe('Map with a marker at latitude 5.56, longitude -0.1969')
    // The map may run its script and open OSM's links, but not navigate the admin.
    expect(iframe.attributes('sandbox')).not.toContain('allow-top-navigation')
    expect(iframe.attributes('loading')).toBe('lazy')

    const link = wrapper.find('a')
    expect(link.attributes('href')).toBe(
      'https://www.google.com/maps/search/?api=1&query=5.56%2C-0.1969'
    )
    expect(link.attributes('target')).toBe('_blank')
    expect(link.text()).toContain('(opens in a new tab)')
    expect(wrapper.find('[role="status"]').exists()).toBe(false)
  })

  it('warns when the point is outside Ghana', () => {
    const swapped = mountPreview('-0.1969', '5.56')
    expect(swapped.find('[role="status"]').text()).toMatch(/outside Ghana/)
  })

  it('follows the fields once typing pauses', async () => {
    vi.useFakeTimers()
    const wrapper = mountPreview('5.56', '-0.1969')
    await wrapper.setProps({ longitude: '-' })
    // Mid-typing, the last good point stays rather than flickering away.
    expect(mapSrc(wrapper).searchParams.get('marker')).toBe('5.56,-0.1969')
    await wrapper.setProps({ longitude: '-1.6244', latitude: '6.6885' })
    await vi.advanceTimersByTimeAsync(400)
    expect(mapSrc(wrapper).searchParams.get('marker')).toBe('6.6885,-1.6244')
    await wrapper.setProps({ latitude: '', longitude: '' })
    await vi.advanceTimersByTimeAsync(400)
    expect(wrapper.find('iframe').exists()).toBe(false)
  })
})
