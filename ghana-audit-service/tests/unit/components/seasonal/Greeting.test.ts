import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { computed, defineComponent, h } from 'vue'
import Greeting from '~/components/seasonal/Greeting.vue'

vi.stubGlobal('computed', computed)
vi.stubGlobal('useLocalePath', () => (path: string) => path)

const NuxtLink = defineComponent({
  props: { to: { type: String, required: true } },
  setup(props, { slots }) {
    return () => h('a', { href: props.to, 'data-router-link': '' }, slots.default?.())
  }
})

const mountGreeting = (props: { text: string; linkUrl?: string | null; badge?: string | null }) =>
  mount(Greeting, { props, global: { stubs: { NuxtLink } } })

describe('SeasonalGreeting', () => {
  it('shows the text as text, never as HTML, with the full text as a tooltip', () => {
    const wrapper = mountGreeting({ text: "<b>Season's Greetings</b>" })
    expect(wrapper.find('b').exists()).toBe(false)
    expect(wrapper.text()).toBe("<b>Season's Greetings</b>")
    expect(wrapper.get('p').attributes('title')).toBe("<b>Season's Greetings</b>")
  })

  it('links a path on this site through the router, and other addresses as plain links', () => {
    const internal = mountGreeting({ text: 'Read the message', linkUrl: '/media/news/x' })
    expect(internal.get('a').attributes('href')).toBe('/media/news/x')
    expect(internal.get('a').attributes('data-router-link')).toBeDefined()

    const external = mountGreeting({ text: 'Read the message', linkUrl: 'https://www.gov.gh/x' })
    expect(external.get('a').attributes('href')).toBe('https://www.gov.gh/x')
    expect(external.get('a').attributes('data-router-link')).toBeUndefined()
  })

  it('shows no label unless given one', () => {
    expect(mountGreeting({ text: 'Hello' }).find('[data-testid="seasonal-badge"]').exists()).toBe(
      false
    )
  })

  it('puts a small gold label before the text, no taller than the 24 px bar controls', () => {
    const wrapper = mountGreeting({
      text: 'Welcome to the new website',
      linkUrl: '/about',
      badge: 'New website'
    })
    const badge = wrapper.get('[data-testid="seasonal-badge"]')
    expect(badge.text()).toBe('New website')
    expect(badge.classes()).toEqual(
      expect.arrayContaining([
        'bg-accent',
        'text-gray-900',
        'uppercase',
        'font-semibold',
        'rounded',
        'leading-4'
      ])
    )
    // Before the text, outside the link, and part of the tooltip.
    expect(wrapper.get('p').element.firstElementChild).toBe(badge.element)
    expect(wrapper.get('a').text()).toBe('Welcome to the new website')
    expect(wrapper.get('p').attributes('title')).toBe('New website: Welcome to the new website')
  })
})
