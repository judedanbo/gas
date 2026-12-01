/**
 * Records of scheduled analytics task runs (analytics_task_runs). See the
 * table's comment in schema/analytics.ts.
 */

export const DETECT_BOTS_TASK = 'analytics:detect-bots'
export const ABUSE_ALERTS_TASK = 'analytics:abuse-alerts'

/** The part of a mysql2 pool this needs; `getPool()` fits. */
interface Executor {
  execute(sql: string, values?: unknown[]): Promise<unknown>
}

/** Note that `task` has just run, with what it reported. */
export async function recordTaskRun(pool: Executor, task: string, result: unknown): Promise<void> {
  await pool.execute(
    `INSERT INTO analytics_task_runs (task, last_run_at, result)
     VALUES (?, NOW(3), ?)
     ON DUPLICATE KEY UPDATE last_run_at = NOW(3), result = VALUES(result)`,
    [task, JSON.stringify(result ?? null)]
  )
}

/**
 * Seconds since `task` last ran, or null if it never has. Worked out in SQL
 * so the database's clock and time zone are the only ones involved.
 */
export async function secondsSinceTaskRun(pool: Executor, task: string): Promise<number | null> {
  const [rows] = (await pool.execute(
    `SELECT TIMESTAMPDIFF(SECOND, last_run_at, NOW(3)) AS seconds
     FROM analytics_task_runs WHERE task = ?`,
    [task]
  )) as [Array<{ seconds: number | string | null }>, unknown]
  const seconds = rows[0]?.seconds
  return seconds == null ? null : Math.max(0, Number(seconds))
}
