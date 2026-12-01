import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { computed } from 'vue'
import type { BotSignature } from '~/composables/useAnalytics'
import VisitorDetails from '../../../../components/admin/analytics/VisitorDetails.vue'

// Translations echo the key and its parameters.
const translate = (key: string, params?: Record<string, unknown>) =>
  params ? `${key} ${JSON.stringify(params)}` : key
vi.stubGlobal('computed', computed)

function visitor(overrides: Partial<BotSignature> = {}): BotSignature {
  return {
    id: 7,
    ipHash: 'a'.repeat(64),
    ip: '41.66.10.7',
    uaHash: 'b'.repeat(64),
    uaFamily: 'script',
    uaSample: 'python-requests/2.32.3',
    firstSeen: '2026-11-28T10:00:00.000Z',
    lastSeen: '2026-12-01T10:00:00.000Z',
    totalRequests: 4211,
    distinctRoutes24h: 212,
    rateLimitHits24h: 17,
    failedLogins24h: 0,
    score: 80,
    reasons: ['scripted_ua:+30', 'fuzz_attempt(3):+50'],
    classification: 'abusive',
    notes: null,
    decidedBy: null,
    decidedByName: null,
    decidedAt: null,
    country: 'GH',
    asn: 30986,
    ...overrides
  }
}

function details(props: { visitor: BotSignature; canDecide?: boolean }) {
  return mount(VisitorDetails, {
    props: { label: '41.66.10.7', canDecide: true, ...props },
    global: { mocks: { $t: translate } }
  })
}

const buttonNames = (wrapper: ReturnType<typeof details>) =>
  wrapper.findAll('button').map((b) => b.attributes('aria-label'))

describe('AdminAnalyticsVisitorDetails', () => {
  it('explains the score in words, with the points for each reason', () => {
    const text = details({ visitor: visitor() }).text()
    expect(text).toContain('analytics.abuse.visitor.whyTitle {"score":80}')
    expect(text).toContain('Browser string of a script or tool (curl, python, …)')
    expect(text).toContain('+30')
    expect(text).toContain('Sent attack payloads (SQL injection, XSS, …) 3 times')
  })

  it('says when the reasons are not recorded yet, or when there were none', () => {
    expect(details({ visitor: visitor({ reasons: null }) }).text()).toContain(
      'analytics.abuse.visitor.reasonsMissing'
    )
    expect(details({ visitor: visitor({ reasons: [], score: 0 }) }).text()).toContain(
      'analytics.abuse.visitor.noSignals'
    )
  })

  it('offers both decisions for an automatic classification', () => {
    expect(buttonNames(details({ visitor: visitor() }))).toEqual([
      'analytics.abuse.leaderboard.markSafeFor {"ip":"41.66.10.7"}',
      'analytics.abuse.leaderboard.forceAbusiveFor {"ip":"41.66.10.7"}'
    ])
  })

  it('offers the other decision and "Return to automatic" once a person has decided', () => {
    const safe = visitor({
      classification: 'safe-allowlist',
      decidedBy: 1,
      decidedByName: 'Ama Mensah',
      decidedAt: '2026-12-01T09:00:00.000Z',
      notes: 'Our uptime monitor'
    })
    const wrapper = details({ visitor: safe })
    expect(buttonNames(wrapper)).toEqual([
      'analytics.abuse.leaderboard.forceAbusiveFor {"ip":"41.66.10.7"}',
      'analytics.abuse.visitor.returnToAutomaticFor {"ip":"41.66.10.7"}'
    ])
    expect(wrapper.text()).toContain('"name":"Ama Mensah"')
    expect(wrapper.text()).toContain('Our uptime monitor')
  })

  it('emits the decision', async () => {
    const wrapper = details({ visitor: visitor() })
    await wrapper.findAll('button')[0].trigger('click')
    expect(wrapper.emitted('decide')).toEqual([['safe-allowlist']])
  })

  it('shows no actions to someone who may not change classifications', () => {
    const wrapper = details({ visitor: visitor(), canDecide: false })
    expect(wrapper.findAll('button')).toHaveLength(0)
    expect(wrapper.text()).toContain('analytics.abuse.visitor.needsEditor')
  })

  it('shows the recorded browser string and hashes', () => {
    const text = details({ visitor: visitor() }).text()
    expect(text).toContain('python-requests/2.32.3')
    expect(text).toContain('a'.repeat(64))
  })
})
