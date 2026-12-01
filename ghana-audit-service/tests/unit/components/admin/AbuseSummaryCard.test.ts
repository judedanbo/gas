import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { computed } from 'vue'
import AbuseSummaryCard from '../../../../components/admin/analytics/AbuseSummaryCard.vue'

// Translations echo the key and its parameters.
const translate = (key: string, params?: Record<string, unknown>) =>
  params ? `${key} ${JSON.stringify(params)}` : key
vi.stubGlobal('computed', computed)
vi.stubGlobal('useI18n', () => ({ t: translate }))

interface CardProps {
  current: number | null
  previous: number | null
  detail?: string
  alert?: boolean
}

function card(props: CardProps) {
  return mount(AbuseSummaryCard, {
    props: { label: 'Critical incidents', actionLabel: 'Show in the timeline', ...props }
  })
}

describe('AdminAnalyticsAbuseSummaryCard', () => {
  it('is a button that reports the figure and what clicking does', async () => {
    const wrapper = card({ current: 1234, previous: 1000 })
    const button = wrapper.get('button')
    expect(button.attributes('type')).toBe('button')
    expect(button.text()).toContain('Critical incidents')
    expect(button.text()).toContain('1,234')
    expect(button.text()).toContain('Show in the timeline')

    await button.trigger('click')
    expect(wrapper.emitted('select')).toHaveLength(1)
  })

  it('says in words how the figure compares with the day before', () => {
    expect(card({ current: 5, previous: 2 }).text()).toContain(
      'analytics.abuse.summary.deltaUp {"count":"3"}'
    )
    expect(card({ current: 2, previous: 5 }).text()).toContain(
      'analytics.abuse.summary.deltaDown {"count":"3"}'
    )
    expect(card({ current: 4, previous: 4 }).text()).toContain('analytics.abuse.summary.deltaSame')
  })

  it('keeps the arrow away from screen readers; the words carry the meaning', () => {
    const arrow = card({ current: 5, previous: 2 }).get('[aria-hidden="true"]')
    expect(arrow.text()).toBe('▲')
  })

  it('is disabled and shows a placeholder while loading', () => {
    const wrapper = card({ current: null, previous: null })
    expect(wrapper.get('button').attributes('disabled')).toBeDefined()
    expect(wrapper.text()).toContain('…')
    expect(wrapper.text()).not.toContain('analytics.abuse.summary.delta')
  })

  it('draws attention only when asked to and the figure is above zero', () => {
    const red = (props: CardProps) => card(props).get('button').classes().includes('bg-red-50')
    expect(red({ current: 1, previous: 0, alert: true })).toBe(true)
    expect(red({ current: 0, previous: 3, alert: true })).toBe(false)
    expect(red({ current: 9, previous: 0 })).toBe(false)
  })

  it('shows the second line when given', () => {
    expect(card({ current: 3, previous: 3, detail: '1 account lockout' }).text()).toContain(
      '1 account lockout'
    )
  })
})
