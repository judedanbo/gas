import { describe, it, expect } from 'vitest'
import { describeReason } from '../../../utils/abuseReasons'

describe('utils/abuseReasons', () => {
  it('describes every reason the detector writes', () => {
    expect(describeReason('scripted_ua:+30')).toEqual({
      label: 'Browser string of a script or tool (curl, python, …)',
      points: '+30'
    })
    expect(describeReason('crawl_signature(60_routes):+25')).toEqual({
      label: 'Visited 60 different routes in 24 hours',
      points: '+25'
    })
    expect(describeReason('credential_pressure(5_failed):+40').label).toBe(
      '5 failed admin sign-ins'
    )
    expect(describeReason('fuzz_attempt(1):+50').label).toBe(
      'Sent attack payloads (SQL injection, XSS, …) 1 time'
    )
    expect(describeReason('hosting_asn(16509):+5').label).toBe(
      'Comes from a hosting or cloud network (AS16509)'
    )
    expect(describeReason('http_1_0:+10')).toEqual({ label: 'Used HTTP/1.0', points: '+10' })
  })

  it('shows a decay as a loss of points', () => {
    expect(describeReason('inactive_halved:-68')).toEqual({
      label: 'Score halved after a week without activity',
      points: '−68'
    })
  })

  it('formats large counts', () => {
    expect(describeReason('download_burst(1200):+20').label).toBe('1,200 downloads in 24 hours')
  })

  it('shows an unknown or malformed code as it is', () => {
    expect(describeReason('new_signal(3):+15')).toEqual({
      label: 'new_signal(3):+15',
      points: '+15'
    })
    expect(describeReason('not a code')).toEqual({ label: 'not a code', points: null })
  })
})
