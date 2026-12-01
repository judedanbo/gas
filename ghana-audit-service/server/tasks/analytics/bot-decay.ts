import { getPool } from '../../database'

/**
 * Decay scores for bot_signatures that haven't been seen in 7 days.
 *
 * Without decay, a one-time burst would keep an IP/UA marked as abusive
 * forever, which is both wrong (the actor could be reassigned the IP) and
 * useless (the dashboard fills with stale rows). Each daily run halves
 * the score, reclassifies, and adds the halving to the row's reasons; rows
 * with score 0 stay at 0. Human-decided rows (decided_by IS NOT NULL) are
 * skipped.
 */

// MySQL applies single-table UPDATE assignments left to right, and a later
// one sees the values set by earlier ones. So everything worked out from the
// old score (classification, the reason) comes before `score` is halved —
// otherwise the classification would follow a quarter of the score. The
// thresholds are classificationForScore()'s (score.ts).
const DECAY_SQL = `
  UPDATE bot_signatures
  SET
    classification = CASE
      WHEN FLOOR(score / 2) >= 60 THEN 'abusive'
      WHEN FLOOR(score / 2) >= 35 THEN 'suspicious'
      WHEN FLOOR(score / 2) >= 10 THEN 'crawler'
      ELSE 'clean'
    END,
    reasons = JSON_ARRAY_APPEND(
      COALESCE(reasons, JSON_ARRAY()),
      '$',
      CONCAT('inactive_halved:-', score - FLOOR(score / 2))
    ),
    score = FLOOR(score / 2)
  WHERE last_seen < (NOW() - INTERVAL 7 DAY)
    AND decided_by IS NULL
    AND score > 0
`

export default defineTask({
  meta: {
    name: 'analytics:bot-decay',
    description: 'Decay scores on stale bot_signatures'
  },
  async run() {
    const pool = getPool()
    const [result] = (await pool.execute(DECAY_SQL)) as [{ affectedRows: number }, unknown]
    return { result: { decayed: result.affectedRows } }
  }
})
