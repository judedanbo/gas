import type { PublicSeasonalTheme, SeasonalThemeResponse } from '~/types'
import {
  SEASONAL_THEMES,
  isSeasonalThemeKey,
  seasonalGreetingText,
  seasonalThemeExcluded,
  type SeasonalThemePreset
} from '~/utils/seasonalTheme'

/**
 * localStorage: the seasons (e.g. ["christmas-2026", "launch-2026"]) this
 * visitor turned the effects off for, as a JSON list — one per season, so
 * turning off Christmas doesn't hide the launch, or the reverse. An earlier
 * version kept a single season as plain text; that is still read.
 */
export const SEASONAL_OPT_OUT_KEY = 'gas-seasonal-effects-off'

/** Seasons kept in that list, most recent last: older ones are long over. */
export const SEASONAL_OPT_OUT_LIMIT = 5

/** sessionStorage: the season whose arrival confetti this visit has already had. */
export const SEASONAL_BURST_KEY = 'gas-seasonal-burst-shown'

// One request per full page load, like the pop-up: in-app navigation keeps
// what was loaded. Module scope lives exactly as long as the loaded page.
let loadStarted = false

/** Test hook: forget that this page load already asked for the theme. */
export function resetSeasonalTheme() {
  loadStarted = false
}

/** The stored list, or the single season an earlier version stored; [] when unreadable. */
export function parseOptOuts(stored: string | null): string[] {
  if (!stored) return []
  if (!stored.startsWith('[')) return [stored]
  try {
    const list: unknown = JSON.parse(stored)
    return Array.isArray(list)
      ? list.filter((item): item is string => typeof item === 'string')
      : []
  } catch {
    return []
  }
}

function readOptOuts(): string[] {
  try {
    return parseOptOuts(localStorage.getItem(SEASONAL_OPT_OUT_KEY))
  } catch {
    return []
  }
}

function writeOptOuts(seasons: string[]) {
  try {
    if (seasons.length) localStorage.setItem(SEASONAL_OPT_OUT_KEY, JSON.stringify(seasons))
    else localStorage.removeItem(SEASONAL_OPT_OUT_KEY)
  } catch {
    // Storage unavailable (private mode): the choice lasts until the next page load.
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
 * season, each theme's apart; CitizensEye pages get nothing.
 */
export function useSeasonalTheme() {
  const theme = useState<PublicSeasonalTheme | null>('seasonal-theme', () => null)
  const optedOutSeasons = useState<string[]>('seasonal-theme-opt-outs', () => [])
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
    () => Boolean(theme.value) && optedOutSeasons.value.includes(theme.value?.season ?? '')
  )

  /** The live theme's preset (Christmas's when none is live or the key is unknown). */
  const preset = computed<SeasonalThemePreset>(() => {
    const key = theme.value?.key
    return SEASONAL_THEMES[isSeasonalThemeKey(key) ? key : 'christmas']
  })

  /** The visitors' on/off button for this theme: its icon, and the i18n keys of its name and tooltips. */
  const toggle = computed(() => preset.value.toggle)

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
    return {
      text: seasonalGreetingText(value, locale.value),
      linkUrl: value.linkUrl,
      /** i18n key of the label before the text (the launch's "New website"), or null. */
      badgeKey: preset.value.greetingBadgeKey ?? null
    }
  })

  async function load() {
    if (loadStarted || excludedHere.value) return
    loadStarted = true
    optedOutSeasons.value = readOptOuts()
    burstShownSeason.value = readBurstShown()
    try {
      theme.value = (await $fetch<SeasonalThemeResponse>('/api/seasonal-theme')).theme
    } catch {
      // Decorations must never break a page: no theme.
    }
  }

  /**
   * The effects button: off for the rest of this season, or on again. Other
   * seasons' choices are kept, so the reverse holds when a different theme is live.
   */
  function setEffectsOn(on: boolean) {
    const season = theme.value?.season
    if (!season) return
    // Read again: another tab may have changed the list since this page loaded.
    const others = [...new Set([...readOptOuts(), ...optedOutSeasons.value])].filter(
      (item) => item !== season
    )
    const seasons = (on ? others : [...others, season]).slice(-SEASONAL_OPT_OUT_LIMIT)
    optedOutSeasons.value = seasons
    writeOptOuts(seasons)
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
    toggle,
    load,
    setEffectsOn
  }
}
