import type { PublicSeasonalTheme, SeasonalThemeResponse } from '~/types'
import { seasonalGreetingText, seasonalThemeExcluded } from '~/utils/seasonalTheme'

/** localStorage: the season (e.g. "christmas-2026") this visitor turned the effects off for. */
export const SEASONAL_OPT_OUT_KEY = 'gas-seasonal-effects-off'

/** sessionStorage: the season whose arrival confetti this visit has already had. */
export const SEASONAL_BURST_KEY = 'gas-seasonal-burst-shown'

// One request per full page load, like the pop-up: in-app navigation keeps
// what was loaded. Module scope lives exactly as long as the loaded page.
let loadStarted = false

/** Test hook: forget that this page load already asked for the theme. */
export function resetSeasonalTheme() {
  loadStarted = false
}

function readOptOut(): string | null {
  try {
    return localStorage.getItem(SEASONAL_OPT_OUT_KEY)
  } catch {
    return null
  }
}

function readBurstShown(): string | null {
  try {
    return sessionStorage.getItem(SEASONAL_BURST_KEY)
  } catch {
    return null
  }
}

function prefersSavingData(): boolean {
  if (!import.meta.client) return false
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
  return connection?.saveData === true
}

/**
 * The seasonal theme set at /admin/seasonal-theme (snow, lights, confetti,
 * bunting, greeting) and what this visitor gets of it.
 *
 * Loaded in the browser after the page is up — public pages come from a shared
 * page cache, so their HTML can't carry it — by components/seasonal/Effects.vue,
 * on pages with the default layout only. Nothing is shown during SSR.
 *
 * The rules (spec §6): snow and confetti need motion (no reduced motion, no
 * Data Saver) — the falling kinds on the home page unless set to every page,
 * the arrival burst once per visit; lights stay still without motion, and the
 * bunting never moves; high-contrast and forced-colours modes get no
 * decorations; the greeting is text and stays; the visitor's "off" lasts the
 * season; CitizensEye pages get nothing.
 */
export function useSeasonalTheme() {
  const theme = useState<PublicSeasonalTheme | null>('seasonal-theme', () => null)
  const optedOutSeason = useState<string | null>('seasonal-theme-opt-out', () => null)
  const burstShownSeason = useState<string | null>('seasonal-theme-burst-shown', () => null)
  const route = useRoute()
  const { locale } = useI18n()
  const { highContrast } = useAccessibility()
  const reducedMotion = usePreferredReducedMotion()
  const forcedColors = useMediaQuery('(forced-colors: active)')
  // Checked once a minute, so a page left open past the end drops the decorations.
  const now = import.meta.client ? useNow({ interval: 60_000 }) : ref(new Date())

  const excludedHere = computed(() => seasonalThemeExcluded(route.path))

  /** Live (by this browser's clock too), and not on a page that never shows it. */
  const active = computed(() => {
    const value = theme.value
    if (!value || excludedHere.value) return false
    return !value.endsAt || new Date(value.endsAt).getTime() > now.value.getTime()
  })

  const plainDisplay = computed(() => highContrast.value || forcedColors.value)
  const motionAllowed = computed(() => reducedMotion.value !== 'reduce' && !prefersSavingData())
  const optedOut = computed(
    () => Boolean(theme.value) && optedOutSeason.value === theme.value?.season
  )

  const decorated = computed(() => active.value && !plainDisplay.value)
  /** Decorations could show here: the "Festive effects" button is offered. */
  const hasDecorations = computed(() => {
    const value = theme.value
    return (
      decorated.value && Boolean(value?.snow || value?.lights || value?.confetti || value?.bunting)
    )
  })
  /** Moving decorations may run: not turned off, and motion is welcome. */
  const canAnimate = computed(() => decorated.value && !optedOut.value && motionAllowed.value)

  const showLights = computed(
    () => decorated.value && Boolean(theme.value?.lights) && !optedOut.value
  )
  const animateLights = computed(() => showLights.value && motionAllowed.value)
  /** The flag bunting is still, so it needs no motion — only not turned off. */
  const showBunting = computed(
    () => decorated.value && Boolean(theme.value?.bunting) && !optedOut.value
  )

  /** Snow on this page? `onHomePage`: the home page, in any language. */
  function snowAllowed(onHomePage: boolean): boolean {
    const snow = theme.value?.snow
    return Boolean(canAnimate.value && snow && (snow.pages === 'all' || onHomePage))
  }

  /** Confetti falling the whole time on this page? Same rule as the snow. */
  function continuousConfettiAllowed(onHomePage: boolean): boolean {
    const confetti = theme.value?.confetti
    return Boolean(
      canAnimate.value && confetti?.continuous && (confetti.pages === 'all' || onHomePage)
    )
  }

  /**
   * The arrival burst is due: once per visit (browser session) and season, on
   * whichever page the visitor lands. Effects.vue plays it and calls
   * markBurstShown() as it starts.
   */
  const burstDue = computed(() => {
    const value = theme.value
    return Boolean(
      canAnimate.value && value?.confetti?.burst && burstShownSeason.value !== value.season
    )
  })

  function markBurstShown() {
    const season = theme.value?.season
    if (!season) return
    burstShownSeason.value = season
    try {
      sessionStorage.setItem(SEASONAL_BURST_KEY, season)
    } catch {
      // Storage unavailable: it may play again on the next full page load.
    }
  }

  const greeting = computed(() => {
    const value = theme.value?.greeting
    if (!active.value || !value) return null
    return { text: seasonalGreetingText(value, locale.value), linkUrl: value.linkUrl }
  })

  async function load() {
    if (loadStarted || excludedHere.value) return
    loadStarted = true
    optedOutSeason.value = readOptOut()
    burstShownSeason.value = readBurstShown()
    try {
      theme.value = (await $fetch<SeasonalThemeResponse>('/api/seasonal-theme')).theme
    } catch {
      // Decorations must never break a page: no theme.
    }
  }

  /** The "Festive effects" button: off for the rest of this season, or on again. */
  function setEffectsOn(on: boolean) {
    const season = theme.value?.season
    if (!season) return
    optedOutSeason.value = on ? null : season
    try {
      if (on) localStorage.removeItem(SEASONAL_OPT_OUT_KEY)
      else localStorage.setItem(SEASONAL_OPT_OUT_KEY, season)
    } catch {
      // Storage unavailable (private mode): the choice lasts until the next page load.
    }
  }

  return {
    theme,
    active,
    optedOut,
    hasDecorations,
    canAnimate,
    showLights,
    animateLights,
    showBunting,
    snowAllowed,
    continuousConfettiAllowed,
    burstDue,
    markBurstShown,
    greeting,
    load,
    setEffectsOn
  }
}
