import { describe, it, expect } from 'vitest'
import {
  composeAlertEmail,
  describeIncident,
  parseRecipients,
  type AlertIncident
} from '../../../../server/utils/analytics/abuseAlerts'

function incident(overrides: Partial<AlertIncident> = {}): AlertIncident {
  return {
    id: 1,
    at: Date.parse('2026-12-01T14:03:00Z') / 1000,
    kind: 'fuzz_attempt',
    ip: '41.66.10.7',
    routePath: '/api/search',
    details: { matches: [{ kind: 'sqli' }] },
    accountName: null,
    ...overrides
  }
}

describe('analytics/abuseAlerts', () => {
  describe('parseRecipients', () => {
    it('reads comma, semicolon or space separated addresses, once each', () => {
      expect(
        parseRecipients('security@audit.gov.gh, IT@audit.gov.gh;it@audit.gov.gh  ops@example.org')
      ).toEqual(['security@audit.gov.gh', 'it@audit.gov.gh', 'ops@example.org'])
    })

    it('drops anything that is not an address', () => {
      expect(parseRecipients('not-an-address, @x.y, a@b')).toEqual([])
      expect(parseRecipients('')).toEqual([])
      expect(parseRecipients(undefined)).toEqual([])
    })
  })

  describe('describeIncident', () => {
    it('names the attack payload', () => {
      expect(describeIncident(incident())).toBe('SQL-injection payload')
      expect(
        describeIncident(incident({ details: '{"matches":[{"kind":"path_traversal"}]}' }))
      ).toBe('Path-traversal payload')
      expect(describeIncident(incident({ details: null }))).toBe('Attack payload')
    })

    it('names the locked account when it is known', () => {
      expect(describeIncident(incident({ kind: 'failed_login', accountName: 'Ama Mensah' }))).toBe(
        'Admin account locked after repeated failed sign-ins (Ama Mensah)'
      )
      expect(describeIncident(incident({ kind: 'failed_login' }))).toBe(
        'Admin account locked after repeated failed sign-ins'
      )
    })
  })

  describe('composeAlertEmail', () => {
    it('summarises the batch in the subject and lists each incident', () => {
      const { subject, text } = composeAlertEmail({
        incidents: [
          incident(),
          incident({ id: 2, kind: 'failed_login', accountName: 'Ama Mensah', ip: null })
        ],
        total: 2,
        lockouts: 1,
        siteName: 'Ghana Audit Service',
        siteUrl: 'https://audit.gov.gh/'
      })
      expect(subject).toBe(
        '[Ghana Audit Service] Critical: 1 admin account lockout, 1 attack payload'
      )
      expect(text).toContain(
        '- 2026-12-01 14:03 UTC · SQL-injection payload · IP 41.66.10.7 · /api/search'
      )
      expect(text).toContain(
        '- 2026-12-01 14:03 UTC · Admin account locked after repeated failed sign-ins (Ama Mensah) · /api/search'
      )
      expect(text).toContain('https://audit.gov.gh/admin/analytics/abuse')
    })

    it('says how many more there are beyond the listed ones', () => {
      const incidents = Array.from({ length: 25 }, (_, i) => incident({ id: i + 1 }))
      const { subject, text } = composeAlertEmail({
        incidents,
        total: 40,
        lockouts: 0,
        siteName: 'GAS',
        siteUrl: 'https://audit.gov.gh'
      })
      expect(subject).toBe('[GAS] Critical: 40 attack payloads')
      expect(text.match(/^- /gm)).toHaveLength(20)
      expect(text).toContain('…and 20 more.')
    })
  })
})
