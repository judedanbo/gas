import { describe, it, expect, vi } from 'vitest'
import {
  BY_ACCOUNT_SQL,
  UNATTRIBUTED_SQL,
  loadSignInAttempts
} from '../../../../server/utils/analytics/signInAttempts'

const NOW = new Date('2026-12-01T12:00:00Z')

function fakePool(byAccount: Record<string, unknown>[], unattributed: Record<string, unknown>) {
  return {
    query: vi.fn(async (sql: string) =>
      sql === BY_ACCOUNT_SQL
        ? [byAccount, []]
        : sql === UNATTRIBUTED_SQL
          ? [[unattributed], []]
          : [[], []]
    )
  }
}

describe('analytics/signInAttempts', () => {
  it('reports each targeted account, saying whether it is locked now', async () => {
    const pool = fakePool(
      [
        {
          user_id: '1',
          attempts: 12,
          ips: 7,
          lockouts: '1',
          last_attempt: new Date('2026-12-01T11:50:00Z'),
          name: 'Ama Mensah',
          role: 'admin',
          locked_until: new Date('2026-12-01T12:10:00Z')
        },
        {
          user_id: 9,
          attempts: 2,
          ips: 1,
          lockouts: null,
          last_attempt: '2026-12-01T09:00:00.000Z',
          name: null,
          role: null,
          locked_until: new Date('2026-12-01T11:00:00Z')
        }
      ],
      { unknown_attempts: '5', unknown_ips: 3, refused: '4' }
    )
    const result = await loadSignInAttempts(pool, 24, NOW)
    expect(pool.query).toHaveBeenCalledWith(BY_ACCOUNT_SQL, [24])
    expect(result).toEqual({
      windowHours: 24,
      accounts: [
        {
          userId: 1,
          name: 'Ama Mensah',
          role: 'admin',
          attempts: 12,
          ips: 7,
          lockouts: 1,
          lastAttempt: '2026-12-01T11:50:00.000Z',
          lockedUntil: '2026-12-01T12:10:00.000Z'
        },
        {
          userId: 9,
          name: null,
          role: null,
          attempts: 2,
          ips: 1,
          lockouts: 0,
          lastAttempt: '2026-12-01T09:00:00.000Z',
          // The lock ended before now.
          lockedUntil: null
        }
      ],
      unknownAccount: { attempts: 5, ips: 3 },
      refused: 4
    })
  })

  it('reports zeros when nothing failed', async () => {
    const result = await loadSignInAttempts(fakePool([], {}), 168, NOW)
    expect(result.accounts).toEqual([])
    expect(result.unknownAccount).toEqual({ attempts: 0, ips: 0 })
    expect(result.refused).toBe(0)
  })
})
