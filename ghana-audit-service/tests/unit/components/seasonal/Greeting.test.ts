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

const mountGreeting = (props: { text: string; linkUrl?: string | null }) =>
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
})
