import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest'
import { computed, reactive, ref, type Ref } from 'vue'
import type { PublicSeasonalTheme } from '~/types'
import {
  SEASONAL_OPT_OUT_KEY,
  resetSeasonalTheme,
  useSeasonalTheme
} from '~/composables/useSeasonalTheme'

// Nuxt and VueUse auto-imports, as globals. They are read when
// useSeasonalTheme() runs, so stubbing after the import above is fine.
const state = new Map<string, Ref<unknown>>()
const route = reactive({ path: '/' })
const locale = ref('en')
const highContrast = ref(false)
const reducedMotion = ref<'reduce' | 'no-preference'>('no-preference')
const forcedColors = ref(false)
const clock = ref(new Date('2026-12-20T12:00:00.000Z'))

vi.stubGlobal('ref', ref)
vi.stubGlobal('computed', computed)
vi.stubGlobal('useState', (key: string, init: () => unknown) => {
  if (!state.has(key)) state.set(key, ref(init()))
  return state.get(key)
})
vi.stubGlobal('useRoute', () => route)
vi.stubGlobal('useI18n', () => ({ locale }))
vi.stubGlobal('useAccessibility', () => ({ highContrast }))
vi.stubGlobal('usePreferredReducedMotion', () => reducedMotion)
vi.stubGlobal('useMediaQuery', () => forcedColors)
vi.stubGlobal('useNow', () => clock)

// tests/setup.ts stubs $fetch with vi.fn().
const fetchMock = $fetch as unknown as Mock

const LIVE: PublicSeasonalTheme = {
  key: 'christmas',
  season: 'christmas-2026',
  endsAt: '2027-01-07T00:00:00.000Z',
  snow: { pages: 'home' },
  lights: true,
  confetti: null,
  bunting: false,
  greeting: { en: "Season's Greetings", ak: 'Akan greeting', linkUrl: null }
}

/** A fresh page load: no state, nothing asked yet. */
function newPageLoad() {
  state.clear()
  resetSeasonalTheme()
}

async function loaded() {
  const theme = useSeasonalTheme()
  await theme.load()
  return theme
}

beforeEach(() => {
  newPageLoad()
  localStorage.clear()
  route.path = '/'
  locale.value = 'en'
  highContrast.value = false
  reducedMotion.value = 'no-preference'
  forcedColors.value = false
  clock.value = new Date('2026-12-20T12:00:00.000Z')
  fetchMock.mockResolvedValue({ theme: LIVE })
})

describe('useSeasonalTheme', () => {
  it('asks for the theme once per page load', async () => {
    await loaded()
    await useSeasonalTheme().load()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock).toHaveBeenCalledWith('/api/seasonal-theme')
  })

  it('neither asks nor shows anything on CitizensEye pages', async () => {
    route.path = '/citizenseye'
    const theme = await loaded()
    expect(fetchMock).not.toHaveBeenCalled()
    expect(theme.greeting.value).toBeNull()
  })

  it('shows everything on the home page, and snow elsewhere only when set to every page', async () => {
    const theme = await loaded()
    expect(theme.snowAllowed(true)).toBe(true)
    expect(theme.snowAllowed(false)).toBe(false)
    expect(theme.showLights.value).toBe(true)
    expect(theme.animateLights.value).toBe(true)
    expect(theme.hasDecorations.value).toBe(true)
    expect(theme.greeting.value).toEqual({ text: "Season's Greetings", linkUrl: null })
  })

  it('drops the snow and stills the lights when the device prefers reduced motion', async () => {
    reducedMotion.value = 'reduce'
    const theme = await loaded()
    expect(theme.snowAllowed(true)).toBe(false)
    expect(theme.showLights.value).toBe(true)
    expect(theme.animateLights.value).toBe(false)
  })

  it('does the same with Data Saver on', async () => {
    Object.defineProperty(navigator, 'connection', {
      value: { saveData: true },
      configurable: true
    })
    try {
      const theme = await loaded()
      expect(theme.snowAllowed(true)).toBe(false)
      expect(theme.animateLights.value).toBe(false)
    } finally {
      Reflect.deleteProperty(navigator, 'connection')
    }
  })

  it('shows no decorations in high-contrast or forced-colours mode, but keeps the greeting', async () => {
    highContrast.value = true
    const theme = await loaded()
    expect(theme.snowAllowed(true)).toBe(false)
    expect(theme.showLights.value).toBe(false)
    expect(theme.hasDecorations.value).toBe(false)
    expect(theme.greeting.value).not.toBeNull()

    highContrast.value = false
    forcedColors.value = true
    expect(theme.showLights.value).toBe(false)
  })

  it('remembers "off" for this season only', async () => {
    const theme = await loaded()
    theme.setEffectsOn(false)
    expect(localStorage.getItem(SEASONAL_OPT_OUT_KEY)).toBe('christmas-2026')
    expect(theme.optedOut.value).toBe(true)
    expect(theme.snowAllowed(true)).toBe(false)
    expect(theme.showLights.value).toBe(false)
    expect(theme.greeting.value).not.toBeNull()

    newPageLoad()
    expect((await loaded()).optedOut.value).toBe(true)

    newPageLoad()
    fetchMock.mockResolvedValue({ theme: { ...LIVE, season: 'christmas-2027' } })
    expect((await loaded()).optedOut.value).toBe(false)
  })

  it('turns the effects back on', async () => {
    const theme = await loaded()
    theme.setEffectsOn(false)
    theme.setEffectsOn(true)
    expect(localStorage.getItem(SEASONAL_OPT_OUT_KEY)).toBeNull()
    expect(theme.optedOut.value).toBe(false)
  })

  it('shows the Akan greeting on Akan pages', async () => {
    locale.value = 'ak'
    expect((await loaded()).greeting.value?.text).toBe('Akan greeting')
  })

  it('takes everything down at the end time on a page left open', async () => {
    const theme = await loaded()
    clock.value = new Date('2027-01-07T00:00:00.000Z')
    expect(theme.active.value).toBe(false)
    expect(theme.greeting.value).toBeNull()
    expect(theme.snowAllowed(true)).toBe(false)
  })

  it('shows nothing when the request fails', async () => {
    fetchMock.mockRejectedValue(new Error('offline'))
    const theme = await loaded()
    expect(theme.theme.value).toBeNull()
    expect(theme.hasDecorations.value).toBe(false)
  })
})
