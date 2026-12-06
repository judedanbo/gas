/**
 * Admin API for the seasonal theme (/admin/seasonal-theme).
 *
 *   GET — every theme's settings, one entry per theme (each theme's built-in
 *         defaults until its first save)
 *   PUT — replace one theme's settings (the body's `theme` says which); the
 *         other themes are left alone. Answers with that theme's entry.
 *
 * There is no DELETE: switching off is a setting, and the greeting and dates
 * are worth keeping for next year.
 */
import type { H3Event } from 'h3'
import { requirePermission, getCurrentUser } from '../../../utils/adminHelpers'
import { logAuditAction, createChangesObject } from '../../../utils/auditLogger'
import { seasonalThemeSchema, validateBody } from '../../../utils/validation'
import { safeError } from '../../../utils/errors'
import { loadSeasonalThemes, saveSeasonalTheme } from '../../../utils/seasonalThemeStore'
import { toAdminSeasonalTheme, toAdminSeasonalThemes } from '../../../utils/transformSeasonalTheme'
import { SEASONAL_THEME_IDS } from '../../../../utils/seasonalTheme'

const AUDIT_ENTITY = 'seasonal_theme'

export default defineEventHandler(async (event) => {
  if (event.method === 'GET') return handleGet(event)
  if (event.method === 'PUT') return handleUpdate(event)

  throw createError({ statusCode: 405, statusMessage: 'Method Not Allowed' })
})

async function handleGet(event: H3Event) {
  requirePermission(event, 'read')

  try {
    return toAdminSeasonalThemes(await loadSeasonalThemes())
  } catch (error) {
    throw safeError('admin:seasonal-theme', error)
  }
}

async function handleUpdate(event: H3Event) {
  requirePermission(event, 'update')

  const user = getCurrentUser(event)
  const input = validateBody(seasonalThemeSchema, await readBody(event))

  try {
    const { theme } = input
    const entryFor = async () =>
      toAdminSeasonalTheme(
        theme,
        (await loadSeasonalThemes()).find((row) => row.theme === theme)
      )

    const before = await entryFor()
    await saveSeasonalTheme(input, user.id)
    const after = await entryFor()

    await logAuditAction(
      event,
      before.isStored ? 'update' : 'create',
      AUDIT_ENTITY,
      SEASONAL_THEME_IDS[theme],
      // The built-in defaults are not something an admin entered.
      before.isStored
        ? createChangesObject({ ...before.settings }, { ...after.settings })
        : { after: { ...after.settings } }
    )

    return after
  } catch (error) {
    throw safeError('admin:seasonal-theme', error)
  }
}
