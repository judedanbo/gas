import { afterEach, describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import AdminOfficeLocationPreview from '~/components/admin/form/AdminOfficeLocationPreview.vue'

// The component relies on Nuxt auto-imports; provide them as globals.
vi.stubGlobal('ref', ref)
vi.stubGlobal('computed', computed)
vi.stubGlobal('watch', watch)
vi.stubGlobal('onBeforeUnmount', onBeforeUnmount)

function mountPreview(latitude: string, longitude: string) {
  return mount(AdminOfficeLocationPreview, {
    props: { latitude, longitude },
    global: { stubs: { Icon: true } }
  })
}

const tileUrls = (wrapper: ReturnType<typeof mountPreview>) =>
  wrapper.findAll('img').map((img) => img.attributes('src'))

describe('AdminOfficeLocationPreview', () => {
  afterEach(() => vi.useRealTimers())

  it('shows nothing until a location is entered', () => {
    const wrapper = mountPreview('', '')
    expect(wrapper.text()).toBe('')
    expect(wrapper.find('img').exists()).toBe(false)
  })

  it('asks for the other number when only one is entered', () => {
    expect(mountPreview('5.56', '').text()).toBe(
      'Enter both latitude and longitude to show the office on a map.'
    )
    expect(mountPreview('', '-0.1969').find('img').exists()).toBe(false)
  })

  it('pins the point on OpenStreetMap images, credited, with a link to check it', () => {
    const wrapper = mountPreview('5.56', '-0.1969')
    const urls = tileUrls(wrapper)
    expect(urls.length).toBeGreaterThan(0)
    expect(urls).toContain('https://tile.openstreetmap.org/16/32732/31754.png')
    for (const img of wrapper.findAll('img')) expect(img.attributes('alt')).toBe('')

    const map = wrapper.find('[role="img"]')
    expect(map.attributes('aria-label')).toBe('Map with a pin at latitude 5.56, longitude -0.1969')

    const links = wrapper.findAll('a')
    expect(links.map((link) => link.attributes('href'))).toEqual([
      'https://www.openstreetmap.org/copyright',
      'https://www.google.com/maps/search/?api=1&query=5.56%2C-0.1969'
    ])
    for (const link of links) {
      expect(link.attributes('target')).toBe('_blank')
      expect(link.text()).toContain('(opens in a new tab)')
    }
    expect(wrapper.find('[role="status"]').exists()).toBe(false)
  })

  it('warns when the point is outside Ghana', () => {
    const swapped = mountPreview('-0.1969', '5.56')
    expect(swapped.find('[role="status"]').text()).toMatch(/outside Ghana/)
  })

  it('zooms in and out within limits', async () => {
    const wrapper = mountPreview('5.56', '-0.1969')
    const [zoomIn, zoomOut] = wrapper.findAll('button')
    expect(zoomIn.text()).toBe('Zoom in')
    expect(zoomOut.text()).toBe('Zoom out')

    await zoomOut.trigger('click')
    expect(tileUrls(wrapper)[0]).toMatch(/\/15\/\d+\/\d+\.png$/)
    await zoomIn.trigger('click')
    await zoomIn.trigger('click')
    await zoomIn.trigger('click')
    expect(tileUrls(wrapper)[0]).toMatch(/\/18\/\d+\/\d+\.png$/)
    expect(zoomIn.attributes('disabled')).toBeDefined()
  })

  it('follows the fields once typing pauses', async () => {
    vi.useFakeTimers()
    const wrapper = mountPreview('5.56', '-0.1969')
    await wrapper.setProps({ longitude: '-' })
    // Mid-typing, the last good point stays rather than flickering away.
    expect(wrapper.find('[role="img"]').exists()).toBe(true)
    await wrapper.setProps({ longitude: '-1.6244', latitude: '6.6885' })
    await vi.advanceTimersByTimeAsync(300)
    expect(wrapper.find('[role="img"]').attributes('aria-label')).toBe(
      'Map with a pin at latitude 6.6885, longitude -1.6244'
    )
    await wrapper.setProps({ latitude: '', longitude: '' })
    await vi.advanceTimersByTimeAsync(300)
    expect(wrapper.find('[role="img"]').exists()).toBe(false)
  })
})
