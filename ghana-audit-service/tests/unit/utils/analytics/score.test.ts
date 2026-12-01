import { describe, it, expect } from 'vitest'
import {
  scoreSignature,
  effectiveClassification,
  becameAbusive,
  classificationForScore,
  type ScoreSnapshot
} from '../../../../server/utils/analytics/score'

function snapshot(overrides: Partial<ScoreSnapshot> = {}): ScoreSnapshot {
  return {
    uaFamily: 'browser',
    totalRequests24h: 10,
    distinctRoutes24h: 5,
    rateLimitHits24h: 0,
    probingHits24h: 0,
    failedLogins24h: 0,
    downloads24h: 0,
    asn: null,
    missingAcceptLanguage: false,
    missingAcceptEncoding: false,
    httpVersion10: false,
    fuzzAttempts24h: 0,
    ...overrides
  }
}

describe('analytics/score', () => {
  describe('scoreSignature', () => {
    it('classifies a normal browser as clean', () => {
      const r = scoreSignature(snapshot({ uaFamily: 'browser' }))
      expect(r.score).toBe(0)
      expect(r.classification).toBe('clean')
      expect(r.reasons).toEqual([])
    })

    it('marks known crawlers as crawler with +10', () => {
      const r = scoreSignature(snapshot({ uaFamily: 'crawler' }))
      expect(r.score).toBe(10)
      expect(r.classification).toBe('crawler')
      expect(r.reasons[0]).toMatch(/known_crawler_ua/)
    })

    it('a scripted UA alone is suspicious', () => {
      const r = scoreSignature(snapshot({ uaFamily: 'script' }))
      expect(r.score).toBe(30)
      expect(r.classification).toBe('crawler')
    })

    it('script UA + crawl signature crosses into suspicious', () => {
      const r = scoreSignature(snapshot({ uaFamily: 'script', distinctRoutes24h: 60 }))
      expect(r.score).toBe(55)
      expect(r.classification).toBe('suspicious')
    })

    it('a probing-path hit alone is suspicious by score (50)', () => {
      const r = scoreSignature(snapshot({ probingHits24h: 1 }))
      expect(r.score).toBe(50)
      expect(r.classification).toBe('suspicious')
    })

    it('probing + scripted + rate-limit hits is abusive', () => {
      const r = scoreSignature(
        snapshot({
          uaFamily: 'script',
          probingHits24h: 1,
          rateLimitHits24h: 3
        })
      )
      // 30 + 50 + 20 = 100
      expect(r.score).toBe(100)
      expect(r.classification).toBe('abusive')
    })

    it('credential pressure (5+ failed logins) adds +40', () => {
      const r = scoreSignature(snapshot({ failedLogins24h: 5 }))
      expect(r.score).toBe(40)
      expect(r.classification).toBe('suspicious')
    })

    it('credential pressure under threshold does not score', () => {
      const r = scoreSignature(snapshot({ failedLogins24h: 4 }))
      expect(r.score).toBe(0)
    })

    it('download burst (>10) adds +20', () => {
      const r = scoreSignature(snapshot({ downloads24h: 11 }))
      expect(r.score).toBe(20)
      expect(r.classification).toBe('crawler')
    })

    it('hosting ASN adds +5 (DigitalOcean)', () => {
      const r = scoreSignature(snapshot({ asn: 14061 }))
      expect(r.score).toBe(5)
      expect(r.classification).toBe('clean')
      expect(r.reasons).toEqual(expect.arrayContaining([expect.stringMatching(/^hosting_asn/)]))
    })

    it('non-hosting ASN does not add to score (Ghanaian ISP)', () => {
      const r = scoreSignature(snapshot({ asn: 37339 }))
      expect(r.score).toBe(0)
    })

    it('hosting ASN tips a scripted UA into suspicious', () => {
      const r = scoreSignature(snapshot({ uaFamily: 'script', asn: 16509 }))
      // 30 (script) + 5 (hosting AWS) = 35 → suspicious threshold
      expect(r.score).toBe(35)
      expect(r.classification).toBe('suspicious')
    })

    it('missing Accept-Language adds +5', () => {
      const r = scoreSignature(snapshot({ missingAcceptLanguage: true }))
      expect(r.score).toBe(5)
      expect(r.reasons).toEqual(['missing_accept_language:+5'])
    })

    it('missing Accept-Encoding adds +5', () => {
      const r = scoreSignature(snapshot({ missingAcceptEncoding: true }))
      expect(r.score).toBe(5)
      expect(r.reasons).toEqual(['missing_accept_encoding:+5'])
    })

    it('HTTP/1.0 adds +10', () => {
      const r = scoreSignature(snapshot({ httpVersion10: true }))
      expect(r.score).toBe(10)
      expect(r.classification).toBe('crawler')
      expect(r.reasons).toEqual(['http_1_0:+10'])
    })

    it('all three header anomalies stack to +20', () => {
      const r = scoreSignature(
        snapshot({
          missingAcceptLanguage: true,
          missingAcceptEncoding: true,
          httpVersion10: true
        })
      )
      expect(r.score).toBe(20)
      expect(r.classification).toBe('crawler')
    })

    it('header anomalies + scripted UA + crawl signature reach abusive', () => {
      const r = scoreSignature(
        snapshot({
          uaFamily: 'script',
          distinctRoutes24h: 60,
          missingAcceptLanguage: true,
          missingAcceptEncoding: true,
          httpVersion10: true
        })
      )
      // 30 (script) + 25 (crawl) + 5 + 5 + 10 = 75
      expect(r.score).toBe(75)
      expect(r.classification).toBe('abusive')
    })

    it('false / undefined header-anomaly fields contribute nothing', () => {
      // Default snapshot has all three as false; explicit undefined also OK.
      const r = scoreSignature(
        snapshot({
          missingAcceptLanguage: undefined,
          missingAcceptEncoding: undefined,
          httpVersion10: undefined
        })
      )
      expect(r.score).toBe(0)
    })

    it('a single fuzz attempt fires +50 (suspicious bucket alone)', () => {
      const r = scoreSignature(snapshot({ fuzzAttempts24h: 1 }))
      expect(r.score).toBe(50)
      expect(r.classification).toBe('suspicious')
      expect(r.reasons).toEqual([expect.stringMatching(/^fuzz_attempt/)])
    })

    it('fuzz + any other signal crosses into abusive', () => {
      const r = scoreSignature(snapshot({ fuzzAttempts24h: 3, uaFamily: 'crawler' }))
      // 50 (fuzz) + 10 (crawler) = 60 → abusive threshold
      expect(r.score).toBe(60)
      expect(r.classification).toBe('abusive')
    })

    it('fuzzAttempts24h = 0 contributes nothing', () => {
      const r = scoreSignature(snapshot({ fuzzAttempts24h: 0 }))
      expect(r.score).toBe(0)
      expect(r.reasons).not.toContainEqual(expect.stringMatching(/^fuzz_attempt/))
    })

    it('empty UA + crawl signature reaches suspicious', () => {
      const r = scoreSignature(snapshot({ uaFamily: 'empty', distinctRoutes24h: 100 }))
      // 25 + 25 = 50
      expect(r.score).toBe(50)
      expect(r.classification).toBe('suspicious')
    })

    it('threshold buckets: 0→clean, 10→crawler, 50→suspicious, 75→abusive', () => {
      expect(scoreSignature(snapshot({ uaFamily: 'browser' })).classification).toBe('clean') // 0
      expect(scoreSignature(snapshot({ uaFamily: 'crawler' })).classification).toBe('crawler') // 10
      expect(scoreSignature(snapshot({ uaFamily: 'script' })).classification).toBe('crawler') // 30
      expect(
        scoreSignature(snapshot({ uaFamily: 'script', rateLimitHits24h: 1 })).classification
      ).toBe('suspicious') // 50
      const high = scoreSignature(
        snapshot({ uaFamily: 'script', distinctRoutes24h: 60, rateLimitHits24h: 1 })
      )
      expect(high.score).toBe(75)
      expect(high.classification).toBe('abusive')
    })

    it('returns reasons matching the signals that fired', () => {
      const r = scoreSignature(
        snapshot({
          uaFamily: 'crawler',
          distinctRoutes24h: 51,
          downloads24h: 11
        })
      )
      expect(r.reasons).toEqual(
        expect.arrayContaining([
          expect.stringMatching(/^known_crawler_ua/),
          expect.stringMatching(/^crawl_signature/),
          expect.stringMatching(/^download_burst/)
        ])
      )
    })
  })

  describe('effectiveClassification', () => {
    it('safe-allowlist override wins over auto-computed abusive', () => {
      expect(effectiveClassification('safe-allowlist', 'abusive')).toBe('safe-allowlist')
    })

    it('abusive override wins over auto-computed clean', () => {
      expect(effectiveClassification('abusive', 'clean')).toBe('abusive')
    })

    it('null/undefined override falls through to auto', () => {
      expect(effectiveClassification(null, 'crawler')).toBe('crawler')
      expect(effectiveClassification(undefined, 'suspicious')).toBe('suspicious')
    })

    it('non-special override (e.g. "clean") still falls through to auto', () => {
      // Only 'safe-allowlist' and 'abusive' are sticky overrides.
      expect(effectiveClassification('clean', 'abusive')).toBe('abusive')
    })
  })

  describe('becameAbusive', () => {
    it('a visitor seen for the first time that scores abusive becomes abusive', () => {
      expect(becameAbusive(null, 'abusive')).toBe(true)
      expect(becameAbusive(null, 'suspicious')).toBe(false)
    })

    it('moving up into abusive counts once', () => {
      expect(becameAbusive({ classification: 'suspicious', decided: false }, 'abusive')).toBe(true)
      expect(becameAbusive({ classification: 'clean', decided: false }, 'abusive')).toBe(true)
    })

    it('staying abusive raises nothing more', () => {
      expect(becameAbusive({ classification: 'abusive', decided: false }, 'abusive')).toBe(false)
    })

    it('a person marking a visitor safe silences it, however high it scores', () => {
      expect(becameAbusive({ classification: 'safe-allowlist', decided: true }, 'abusive')).toBe(
        false
      )
    })

    it('any decided classification stands, as the detector never changes it', () => {
      expect(becameAbusive({ classification: 'abusive', decided: true }, 'abusive')).toBe(false)
      expect(becameAbusive({ classification: 'clean', decided: true }, 'abusive')).toBe(false)
    })
  })

  describe('classificationForScore', () => {
    it('uses the detector thresholds', () => {
      expect(classificationForScore(0)).toBe('clean')
      expect(classificationForScore(9)).toBe('clean')
      expect(classificationForScore(10)).toBe('crawler')
      expect(classificationForScore(35)).toBe('suspicious')
      expect(classificationForScore(59)).toBe('suspicious')
      expect(classificationForScore(60)).toBe('abusive')
      expect(classificationForScore(135)).toBe('abusive')
    })
  })
})
