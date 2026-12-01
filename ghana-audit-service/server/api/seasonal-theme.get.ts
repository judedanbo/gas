import type { SeasonalThemeResponse } from '~/types'
import { logError } from '../utils/logger'
import { loadSeasonalTheme } from '../utils/seasonalThemeStore'
import { toPublicSeasonalTheme } from '../utils/transformSeasonalTheme'

/**
 * The seasonal theme to decorate public pages with, if one is live right now
 * (admin: /admin/seasonal-theme).
 *
 * The browser asks once per full page load (components/seasonal/Effects.vue),
 * because public pages come from a shared page cache and can't carry it. The
 * route rule caches the answer for 30 s per pod. Decorations must never break
 * a page, so this never fails: any error is logged and answered with no theme.
 */
export default defineEventHandler(async (): Promise<SeasonalThemeResponse> => {
  try {
    return { theme: toPublicSeasonalTheme(await loadSeasonalTheme(), new Date()) }
  } catch (error) {
    logError('seasonal-theme', error)
    return { theme: null }
  }
})
