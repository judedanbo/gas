import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { computed, defineComponent, h, onMounted, reactive, watch } from 'vue'
import Effects from '~/components/seasonal/Effects.vue'

const load = vi.fn()
const snowAllowed = vi.fn((onHomePage: boolean) => onHomePage)
const route = reactive({ path: '/' })

vi.stubGlobal('computed', computed)
vi.stubGlobal('watch', watch)
vi.stubGlobal('onMounted', onMounted)
vi.stubGlobal('useRoute', () => route)
vi.stubGlobal('useLocalePath', () => (path: string) => path)
vi.stubGlobal('useSeasonalTheme', () => ({ load, snowAllowed }))

// Stands in for the lazily loaded snow (a render function: tests have no template compiler).
const LazySeasonalSnowfall = defineComponent({ render: () => h('canvas') })

const mountEffects = () => mount(Effects, { global: { stubs: { LazySeasonalSnowfall } } })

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
    route.path = '/'
  })

  it('loads the theme once the browser is idle', async () => {
    mountEffects()
    await flushPromises()
    expect(load).toHaveBeenCalled()
  })

  it('shows the snow only where it is allowed', async () => {
    expect(mountEffects().find('canvas').exists()).toBe(true)
    route.path = '/reports'
    expect(mountEffects().find('canvas').exists()).toBe(false)
  })
})
