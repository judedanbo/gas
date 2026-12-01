import { requirePermission } from '../../../utils/adminHelpers'
import { getPool } from '../../../database'
import { loadAbuseSummary } from '../../../utils/analytics/abuseSummary'
import { DETECT_BOTS_TASK, secondsSinceTaskRun } from '../../../utils/analytics/taskRuns'

/**
 * Summary figures for the top of the Abuse tab: critical incidents, visitors
 * that became abusive, failed admin sign-ins (with lockouts) and fuzzing
 * senders, for the last 24 hours and the 24 hours before — plus how long ago
 * the detector last scored visitors (null if it has not run since
 * analytics_task_runs was added). The admin sidebar and the Overview tab
 * poll this too.
 */
export default defineEventHandler(async (event) => {
  requirePermission(event, 'read')
  const pool = getPool()
  const [summary, detectorLastRunSecondsAgo] = await Promise.all([
    loadAbuseSummary(pool),
    secondsSinceTaskRun(pool, DETECT_BOTS_TASK)
  ])
  return { ...summary, detectorLastRunSecondsAgo }
})
