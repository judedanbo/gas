/**
 * Admin API for the seasonal theme (/admin/seasonal-theme).
 *
 *   GET — the settings (the built-in defaults until the first save)
 *   PUT — replace them
 *
 * There is no DELETE: switching off is a setting, and the greeting and dates
 * are worth keeping for next year.
 */
import type { H3Event } from 'h3'
import { requirePermission, getCurrentUser } from '../../../utils/adminHelpers'
import { logAuditAction, createChangesObject } from '../../../utils/auditLogger'
import { seasonalThemeSchema, validateBody } from '../../../utils/validation'
import { safeError } from '../../../utils/errors'
import { loadSeasonalTheme, saveSeasonalTheme } from '../../../utils/seasonalThemeStore'
import { toAdminSeasonalTheme } from '../../../utils/transformSeasonalTheme'

const AUDIT_ENTITY = 'seasonal_theme'

export default defineEventHandler(async (event) => {
  if (event.method === 'GET') return handleGet(event)
  if (event.method === 'PUT') return handleUpdate(event)

  throw createError({ statusCode: 405, statusMessage: 'Method Not Allowed' })
})

async function handleGet(event: H3Event) {
  requirePermission(event, 'read')

  try {
    return toAdminSeasonalTheme(await loadSeasonalTheme())
  } catch (error) {
    throw safeError('admin:seasonal-theme', error)
  }
}

async function handleUpdate(event: H3Event) {
  requirePermission(event, 'update')

  const user = getCurrentUser(event)
  const input = validateBody(seasonalThemeSchema, await readBody(event))

  try {
    const before = toAdminSeasonalTheme(await loadSeasonalTheme())
    await saveSeasonalTheme(input, user.id)
    const after = toAdminSeasonalTheme(await loadSeasonalTheme())

    await logAuditAction(
      event,
      before.isStored ? 'update' : 'create',
      AUDIT_ENTITY,
      null,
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
