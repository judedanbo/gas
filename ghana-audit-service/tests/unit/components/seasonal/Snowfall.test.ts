import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { onMounted, ref, watch } from 'vue'
import Snowfall from '~/components/seasonal/Snowfall.vue'

const raf = { pause: vi.fn(), resume: vi.fn() }

vi.stubGlobal('ref', ref)
vi.stubGlobal('watch', watch)
vi.stubGlobal('onMounted', onMounted)
vi.stubGlobal('useColorMode', () => ref('light'))
vi.stubGlobal('useDocumentVisibility', () => ref('visible'))
vi.stubGlobal('useRafFn', () => raf)
vi.stubGlobal('useDebounceFn', (fn: () => void) => fn)
vi.stubGlobal('useResizeObserver', vi.fn())

describe('SeasonalSnowfall', () => {
  beforeEach(() => {
    raf.pause.mockClear()
    raf.resume.mockClear()
  })

  it('is decoration only, fixed over the page under the header', () => {
    const canvas = mount(Snowfall).get('canvas')
    expect(canvas.attributes('aria-hidden')).toBe('true')
    expect(canvas.classes()).toEqual(
      expect.arrayContaining([
        'fixed',
        'inset-0',
        'z-seasonal',
        'pointer-events-none',
        'print:hidden'
      ])
    )
  })

  it('fills its parent instead when contained (the admin preview)', () => {
    const canvas = mount(Snowfall, { props: { contained: true } }).get('canvas')
    expect(canvas.classes()).toContain('absolute')
    expect(canvas.classes()).not.toContain('fixed')
  })

  it('starts falling once mounted', () => {
    mount(Snowfall)
    expect(raf.resume).toHaveBeenCalled()
  })
})
