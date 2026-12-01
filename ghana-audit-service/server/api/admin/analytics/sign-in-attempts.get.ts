import { requirePermission } from '../../../utils/adminHelpers'
import { getPool } from '../../../database'
import { loadSignInAttempts } from '../../../utils/analytics/signInAttempts'

const WINDOW_HOURS: Record<string, number> = {
  '24h': 24,
  '7d': 24 * 7,
  '30d': 24 * 30
}

/**
 * Failed admin sign-ins by targeted account, for the Abuse tab.
 *
 * Query params:
 *   window: '24h' | '7d' | '30d' (default '7d')
 */
export default defineEventHandler(async (event) => {
  requirePermission(event, 'read')
  const query = getQuery(event)
  const windowKey = typeof query.window === 'string' ? query.window : '7d'
  const hours = WINDOW_HOURS[windowKey] ?? WINDOW_HOURS['7d']
  return await loadSignInAttempts(getPool(), hours)
})
