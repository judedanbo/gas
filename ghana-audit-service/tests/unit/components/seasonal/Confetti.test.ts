import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { onMounted, ref, watch } from 'vue'
import Confetti from '~/components/seasonal/Confetti.vue'

const raf = {
  pause: vi.fn(),
  resume: vi.fn(),
  frame: null as null | ((args: { delta: number }) => void)
}

vi.stubGlobal('ref', ref)
vi.stubGlobal('watch', watch)
vi.stubGlobal('onMounted', onMounted)
vi.stubGlobal('useDocumentVisibility', () => ref('visible'))
vi.stubGlobal('useRafFn', (frame: (args: { delta: number }) => void) => {
  raf.frame = frame
  return { pause: raf.pause, resume: raf.resume }
})
vi.stubGlobal('useDebounceFn', (fn: () => void) => fn)
vi.stubGlobal('useResizeObserver', vi.fn())

describe('SeasonalConfetti', () => {
  beforeEach(() => {
    raf.pause.mockClear()
    raf.resume.mockClear()
    raf.frame = null
  })

  it('is decoration only, fixed over the page under the header', () => {
    const canvas = mount(Confetti).get('canvas')
    expect(canvas.attributes('aria-hidden')).toBe('true')
    expect(canvas.attributes('data-testid')).toBe('seasonal-confetti')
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
    const canvas = mount(Confetti, { props: { contained: true } }).get('canvas')
    expect(canvas.classes()).toContain('absolute')
    expect(canvas.classes()).not.toContain('fixed')
  })

  it('starts falling once mounted', () => {
    mount(Confetti)
    expect(raf.resume).toHaveBeenCalled()
  })

  it('ends a burst with `done` once nothing is left falling, and stops drawing', () => {
    // happy-dom gives the canvas no size, so there is nothing to fall.
    const wrapper = mount(Confetti, { props: { mode: 'burst' } })
    expect(wrapper.get('canvas').attributes('data-testid')).toBe('seasonal-confetti-burst')
    raf.frame?.({ delta: 33 })
    expect(wrapper.emitted('done')).toHaveLength(1)
    expect(raf.pause).toHaveBeenCalled()
    raf.frame?.({ delta: 33 })
    expect(wrapper.emitted('done')).toHaveLength(1)
  })

  it('never ends the continuous fall', () => {
    const wrapper = mount(Confetti, { props: { mode: 'continuous' } })
    raf.frame?.({ delta: 33 })
    expect(wrapper.emitted('done')).toBeUndefined()
  })
})
