import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest'
import { computed, reactive, ref, type Ref } from 'vue'
import type { PublicSeasonalTheme } from '~/types'
import { SEASONAL_THEMES } from '~/utils/seasonalTheme'
import {
  SEASONAL_BURST_KEY,
  SEASONAL_OPT_OUT_KEY,
  SEASONAL_OPT_OUT_LIMIT,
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
    expect(theme.greeting.value).toEqual({
      text: "Season's Greetings",
      linkUrl: null,
      badgeKey: null
    })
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
    expect(JSON.parse(localStorage.getItem(SEASONAL_OPT_OUT_KEY) as string)).toEqual([
      'christmas-2026'
    ])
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

  it('still reads an "off" kept as a single season by an earlier version', async () => {
    localStorage.setItem(SEASONAL_OPT_OUT_KEY, 'christmas-2026')
    const theme = await loaded()
    expect(theme.optedOut.value).toBe(true)

    theme.setEffectsOn(true)
    expect(theme.optedOut.value).toBe(false)
    expect(localStorage.getItem(SEASONAL_OPT_OUT_KEY)).toBeNull()
  })

  it('ignores a stored "off" it cannot read', async () => {
    localStorage.setItem(SEASONAL_OPT_OUT_KEY, '{"not":"a list"}')
    expect((await loaded()).optedOut.value).toBe(false)
  })

  it(`keeps only the last ${SEASONAL_OPT_OUT_LIMIT} seasons turned off`, async () => {
    const older = ['christmas-2020', 'christmas-2021', 'christmas-2022', 'christmas-2023', 'x-1']
    localStorage.setItem(SEASONAL_OPT_OUT_KEY, JSON.stringify(older))
    const theme = await loaded()
    theme.setEffectsOn(false)
    const kept = JSON.parse(localStorage.getItem(SEASONAL_OPT_OUT_KEY) as string)
    expect(kept).toHaveLength(SEASONAL_OPT_OUT_LIMIT)
    expect(kept.at(-1)).toBe('christmas-2026')
    expect(kept).not.toContain('christmas-2020')
  })

  it("offers Christmas's button: its icon, name and tooltips", async () => {
    const theme = await loaded()
    expect(theme.toggle.value).toEqual(SEASONAL_THEMES.christmas.toggle)
  })

  it("falls back to Christmas's button when there is no theme", () => {
    expect(useSeasonalTheme().toggle.value).toEqual(SEASONAL_THEMES.christmas.toggle)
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

describe('useSeasonalTheme — website launch', () => {
  const LAUNCH: PublicSeasonalTheme = {
    ...LIVE,
    key: 'launch',
    season: 'launch-2026',
    snow: null,
    lights: false,
    confetti: { burst: true, continuous: false, pages: 'home' },
    bunting: true,
    greeting: { en: 'Welcome to the new Ghana Audit Service website', ak: null, linkUrl: null }
  }
  const withConfetti = (confetti: PublicSeasonalTheme['confetti']) => ({
    theme: { ...LAUNCH, confetti }
  })

  beforeEach(() => {
    sessionStorage.clear()
    fetchMock.mockResolvedValue({ theme: LAUNCH })
  })

  it('shows the bunting, offers the button and has the arrival burst due', async () => {
    const theme = await loaded()
    expect(theme.showBunting.value).toBe(true)
    expect(theme.showLights.value).toBe(false)
    expect(theme.hasDecorations.value).toBe(true)
    expect(theme.burstDue.value).toBe(true)
  })

  it('has its own button and a "New website" label before the greeting', async () => {
    const theme = await loaded()
    expect(theme.toggle.value).toEqual(SEASONAL_THEMES.launch.toggle)
    expect(theme.toggle.value.labelKey).toBe('seasonal.launch.effects')
    expect(theme.greeting.value?.badgeKey).toBe('seasonal.launch.badge')
  })

  it('keeps "off" apart from Christmas, both ways', async () => {
    fetchMock.mockResolvedValue({ theme: LIVE })
    ;(await loaded()).setEffectsOn(false)

    newPageLoad()
    fetchMock.mockResolvedValue({ theme: LAUNCH })
    const launch = await loaded()
    expect(launch.optedOut.value).toBe(false)
    launch.setEffectsOn(false)
    expect(JSON.parse(localStorage.getItem(SEASONAL_OPT_OUT_KEY) as string)).toEqual([
      'christmas-2026',
      'launch-2026'
    ])

    newPageLoad()
    fetchMock.mockResolvedValue({ theme: LIVE })
    const christmas = await loaded()
    expect(christmas.optedOut.value).toBe(true)
    christmas.setEffectsOn(true)
    expect(christmas.optedOut.value).toBe(false)

    newPageLoad()
    fetchMock.mockResolvedValue({ theme: LAUNCH })
    expect((await loaded()).optedOut.value).toBe(true)
  })

  it('plays the burst once per visit, and again on the next visit', async () => {
    const theme = await loaded()
    theme.markBurstShown()
    expect(theme.burstDue.value).toBe(false)
    expect(sessionStorage.getItem(SEASONAL_BURST_KEY)).toBe('launch-2026')

    newPageLoad()
    expect((await loaded()).burstDue.value).toBe(false)

    newPageLoad()
    sessionStorage.clear()
    expect((await loaded()).burstDue.value).toBe(true)
  })

  it('has no confetti with reduced motion, but keeps the still bunting', async () => {
    reducedMotion.value = 'reduce'
    fetchMock.mockResolvedValue(withConfetti({ burst: true, continuous: true, pages: 'all' }))
    const theme = await loaded()
    expect(theme.burstDue.value).toBe(false)
    expect(theme.continuousConfettiAllowed(true)).toBe(false)
    expect(theme.showBunting.value).toBe(true)
  })

  it('drops the confetti and the bunting when the visitor turns the effects off', async () => {
    fetchMock.mockResolvedValue(withConfetti({ burst: true, continuous: true, pages: 'all' }))
    const theme = await loaded()
    theme.setEffectsOn(false)
    expect(theme.burstDue.value).toBe(false)
    expect(theme.continuousConfettiAllowed(true)).toBe(false)
    expect(theme.showBunting.value).toBe(false)
    expect(theme.greeting.value?.text).toBe('Welcome to the new Ghana Audit Service website')
  })

  it('lets the continuous confetti fall on the home page, or on every page when set', async () => {
    fetchMock.mockResolvedValue(withConfetti({ burst: false, continuous: true, pages: 'home' }))
    const homeOnly = await loaded()
    expect(homeOnly.continuousConfettiAllowed(true)).toBe(true)
    expect(homeOnly.continuousConfettiAllowed(false)).toBe(false)

    newPageLoad()
    fetchMock.mockResolvedValue(withConfetti({ burst: false, continuous: true, pages: 'all' }))
    expect((await loaded()).continuousConfettiAllowed(false)).toBe(true)
  })

  it('shows no bunting or confetti in high-contrast mode', async () => {
    highContrast.value = true
    const theme = await loaded()
    expect(theme.showBunting.value).toBe(false)
    expect(theme.burstDue.value).toBe(false)
    expect(theme.hasDecorations.value).toBe(false)
  })
})
