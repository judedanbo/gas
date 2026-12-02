import { describe, it, expect, vi, afterEach, beforeAll, beforeEach } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { computed, defineComponent, h, nextTick, onMounted, reactive, ref, watch } from 'vue'
import Effects from '~/components/seasonal/Effects.vue'

const load = vi.fn()
const snowAllowed = vi.fn((onHomePage: boolean) => onHomePage)
const continuousConfettiAllowed = vi.fn((_onHomePage: boolean) => false)
const burstDue = ref(false)
const canAnimate = ref(true)
const markBurstShown = vi.fn(() => {
  burstDue.value = false
})
const route = reactive({ path: '/' })

vi.stubGlobal('ref', ref)
vi.stubGlobal('computed', computed)
vi.stubGlobal('watch', watch)
vi.stubGlobal('onMounted', onMounted)
vi.stubGlobal('useRoute', () => route)
vi.stubGlobal('useLocalePath', () => (path: string) => path)
vi.stubGlobal('useSeasonalTheme', () => ({
  load,
  canAnimate,
  snowAllowed,
  continuousConfettiAllowed,
  burstDue,
  markBurstShown
}))

// Stand-ins for the lazily loaded canvases (render functions: tests have no template compiler).
const LazySeasonalSnowfall = defineComponent({ render: () => h('canvas', { class: 'snow' }) })
const LazySeasonalConfetti = defineComponent({
  props: { mode: { type: String, default: 'continuous' } },
  emits: ['done'],
  setup: (props) => () => h('canvas', { class: `confetti-${props.mode}` })
})

const mountEffects = () =>
  mount(Effects, { global: { stubs: { LazySeasonalSnowfall, LazySeasonalConfetti } } })

// The stubbed composable's refs are shared: an earlier test's component must not
// react to this test's changes.
enableAutoUnmount(afterEach)

describe('SeasonalEffects', () => {
  beforeAll(() => {
    // Run idle work straight away, on the window object the component reads.
    Object.defineProperty(window, 'requestIdleCallback', {
      configurable: true,
      value: (task: () => void) => {
        task()
        return 1
      }
    })
  })

  beforeEach(() => {
    load.mockClear()
    markBurstShown.mockClear()
    continuousConfettiAllowed.mockImplementation(() => false)
    burstDue.value = false
    canAnimate.value = true
    route.path = '/'
  })

  it('loads the theme once the browser is idle', async () => {
    mountEffects()
    await flushPromises()
    expect(load).toHaveBeenCalled()
  })

  it('shows the snow only where it is allowed', async () => {
    expect(mountEffects().find('canvas.snow').exists()).toBe(true)
    route.path = '/reports'
    expect(mountEffects().find('canvas.snow').exists()).toBe(false)
  })

  it('plays the arrival burst once it is due, marking it shown, until it is done', async () => {
    const wrapper = mountEffects()
    expect(wrapper.find('canvas.confetti-burst').exists()).toBe(false)

    burstDue.value = true
    await nextTick()
    expect(wrapper.find('canvas.confetti-burst').exists()).toBe(true)
    expect(markBurstShown).toHaveBeenCalledTimes(1)

    wrapper.findComponent(LazySeasonalConfetti).vm.$emit('done')
    await nextTick()
    expect(wrapper.find('canvas.confetti-burst').exists()).toBe(false)
  })

  it('stops the burst at once when the effects are turned off', async () => {
    const wrapper = mountEffects()
    burstDue.value = true
    await nextTick()
    canAnimate.value = false
    await nextTick()
    expect(wrapper.find('canvas.confetti-burst').exists()).toBe(false)
  })

  it('follows the burst with the continuous confetti where it is allowed', async () => {
    continuousConfettiAllowed.mockImplementation(() => true)
    const wrapper = mountEffects()
    expect(wrapper.find('canvas.confetti-continuous').exists()).toBe(true)

    burstDue.value = true
    await nextTick()
    expect(wrapper.find('canvas.confetti-burst').exists()).toBe(true)
    expect(wrapper.find('canvas.confetti-continuous').exists()).toBe(false)

    wrapper.findComponent(LazySeasonalConfetti).vm.$emit('done')
    await nextTick()
    expect(wrapper.find('canvas.confetti-continuous').exists()).toBe(true)
  })
})
