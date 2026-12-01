import { describe, it, expect, vi } from 'vitest'
import {
  ABUSE_SUMMARY_SQL,
  loadAbuseSummary
} from '../../../../server/utils/analytics/abuseSummary'

function fakePool(rowsBySql: Map<string, Record<string, unknown>[]>) {
  return {
    query: vi.fn(async (sql: string) => [rowsBySql.get(sql) ?? [], []])
  }
}

describe('analytics/abuseSummary', () => {
  it('reads each figure for the last 24 hours and the 24 before', async () => {
    const pool = fakePool(
      new Map([
        // SUM() arrives from mysql2 as a DECIMAL string, COUNT() as a number.
        [ABUSE_SUMMARY_SQL.critical, [{ current: '3', previous: '1' }]],
        [ABUSE_SUMMARY_SQL.newlyAbusive, [{ current: 2, previous: 0 }]],
        [
          ABUSE_SUMMARY_SQL.failedLogins,
          [{ current: '7', previous: '4', lockouts_current: '1', lockouts_previous: '0' }]
        ],
        [ABUSE_SUMMARY_SQL.fuzzSenders, [{ current: 5, previous: 9 }]]
      ])
    )

    await expect(loadAbuseSummary(pool)).resolves.toEqual({
      windowHours: 24,
      critical: { current: 3, previous: 1 },
      newlyAbusive: { current: 2, previous: 0 },
      failedLogins: { current: 7, previous: 4, lockouts: { current: 1, previous: 0 } },
      fuzzSenders: { current: 5, previous: 9 }
    })
    expect(pool.query).toHaveBeenCalledTimes(4)
  })

  it('reports zeros when there is nothing, never null', async () => {
    const pool = fakePool(
      new Map([[ABUSE_SUMMARY_SQL.critical, [{ current: null, previous: null }]]])
    )
    const summary = await loadAbuseSummary(pool)
    expect(summary.critical).toEqual({ current: 0, previous: 0 })
    expect(summary.failedLogins).toEqual({
      current: 0,
      previous: 0,
      lockouts: { current: 0, previous: 0 }
    })
  })

  it('narrows every query by severity or kind, so it can use an index', () => {
    expect(ABUSE_SUMMARY_SQL.critical).toContain("severity = 'critical'")
    expect(ABUSE_SUMMARY_SQL.newlyAbusive).toContain("kind = 'signature_abusive'")
    expect(ABUSE_SUMMARY_SQL.failedLogins).toContain("kind = 'failed_login'")
    expect(ABUSE_SUMMARY_SQL.fuzzSenders).toContain("kind = 'fuzz_attempt'")
    for (const sql of Object.values(ABUSE_SUMMARY_SQL)) {
      expect(sql).toContain('INTERVAL 48 HOUR')
    }
  })
})
