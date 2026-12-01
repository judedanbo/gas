import { describe, it, expect } from 'vitest'
import {
  TREND_WINDOWS,
  fillTrendBuckets,
  trendAlignment,
  trendQueryParams
} from '../../../../server/utils/analytics/incidentTrend'

// 12:20 UTC: the hour in progress runs to 13:00.
const NOW = Date.parse('2026-12-01T12:20:00Z')

describe('analytics/incidentTrend', () => {
  it('has a bucket for every hour of the last day, oldest first, empty ones zero', () => {
    const buckets = fillTrendBuckets([], TREND_WINDOWS['24h'], NOW)
    expect(buckets).toHaveLength(24)
    expect(buckets[0].start).toBe('2026-11-30T13:00:00.000Z')
    // The latest bucket is the hour in progress.
    expect(buckets[23].start).toBe('2026-12-01T12:00:00.000Z')
    expect(buckets.every((b) => b.info + b.warning + b.critical === 0)).toBe(true)
  })

  it('puts counts in the bucket they were counted back to', () => {
    const buckets = fillTrendBuckets(
      [
        { ago: 0, severity: 'critical', n: '2' },
        { ago: '0', severity: 'warning', n: 30 },
        { ago: 2, severity: 'info', n: 5 }
      ],
      TREND_WINDOWS['24h'],
      NOW
    )
    expect(buckets[23]).toMatchObject({ critical: 2, warning: 30, info: 0 })
    expect(buckets[21]).toMatchObject({ info: 5 })
  })

  it('keeps an incident at the window edge, and treats unknown severities as info', () => {
    const buckets = fillTrendBuckets(
      [
        { ago: 24, severity: 'warning', n: 1 },
        { ago: 3, severity: 'weird', n: 4 }
      ],
      TREND_WINDOWS['24h'],
      NOW
    )
    expect(buckets[0].warning).toBe(1)
    expect(buckets[20].info).toBe(4)
  })

  it('uses 3-hour buckets for a week and days for a month', () => {
    expect(fillTrendBuckets([], TREND_WINDOWS['7d'], NOW)).toHaveLength(56)
    expect(fillTrendBuckets([], TREND_WINDOWS['30d'], NOW)).toHaveLength(30)
  })

  it('lines buckets up with whole hours, 3-hour blocks and days', () => {
    expect(trendAlignment(TREND_WINDOWS['24h'], NOW)).toEqual({
      end: Date.parse('2026-12-01T13:00:00Z'),
      secondsToEnd: 40 * 60
    })
    expect(trendAlignment(TREND_WINDOWS['7d'], NOW).end).toBe(Date.parse('2026-12-01T15:00:00Z'))
    expect(trendAlignment(TREND_WINDOWS['30d'], NOW).end).toBe(Date.parse('2026-12-02T00:00:00Z'))
  })

  it('asks only for incidents from the oldest bucket on', () => {
    // 40 minutes to the hour's end; 1-hour buckets; from 23h20m ago (13:00 yesterday).
    expect(trendQueryParams(TREND_WINDOWS['24h'], NOW)).toEqual([2400, 3600, 24 * 3600 - 2400])
  })
})
