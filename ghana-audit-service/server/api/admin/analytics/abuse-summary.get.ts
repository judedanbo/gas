import { requirePermission } from '../../../utils/adminHelpers'
import { getPool } from '../../../database'
import { loadAbuseSummary } from '../../../utils/analytics/abuseSummary'

/**
 * Summary figures for the top of the Abuse tab: critical incidents, visitors
 * that became abusive, failed admin sign-ins (with lockouts) and fuzzing
 * senders, for the last 24 hours and the 24 hours before.
 */
export default defineEventHandler(async (event) => {
  requirePermission(event, 'read')
  return await loadAbuseSummary(getPool())
})
