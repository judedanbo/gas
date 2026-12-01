import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { computed } from 'vue'
import ProfileCard from '~/components/ui/ProfileCard.vue'

// Auto-imported in Nuxt; absent under plain Vitest.
vi.stubGlobal('computed', computed)

const PROFILE = '/about/board-members/board-chairperson'
const EMAIL = 'mailto:chair@example.org'

function mountCard(props: Record<string, unknown> = {}, slots: Record<string, string> = {}) {
  return mount(ProfileCard, {
    props: { name: 'Ama Mensah', title: 'Chairperson', bio: 'Leads the board.', ...props },
    slots,
    global: {
      stubs: {
        NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
        UiBaseImage: { props: ['src', 'alt'], template: '<img :src="src" :alt="alt" />' },
        UiBadge: { template: '<span><slot /></span>' },
        Icon: { template: '<i />' }
      }
    }
  })
}

const hrefs = (wrapper: ReturnType<typeof mountCard>) =>
  wrapper.findAll('a').map((link) => link.attributes('href'))

describe('UiProfileCard', () => {
  it('shows the name as a plain heading when the card leads nowhere', () => {
    const wrapper = mountCard()

    expect(wrapper.find('h3').text()).toBe('Ama Mensah')
    expect(wrapper.find('a').exists()).toBe(false)
    expect(wrapper.classes()).not.toContain('relative')
  })

  it('puts the profile link on the name alone', () => {
    const wrapper = mountCard({ to: PROFILE, image: '/uploads/ama.jpg' })

    const link = wrapper.find('h3 > a')
    expect(link.attributes('href')).toBe(PROFILE)
    // Its accessible name is the person, not the whole card.
    expect(link.text()).toBe('Ama Mensah')
    expect(hrefs(wrapper)).toEqual([PROFILE])
  })

  it('stretches that link over the card', () => {
    const wrapper = mountCard({ to: PROFILE })

    // The link's ::after fills the nearest positioned ancestor: the card root.
    expect(wrapper.classes()).toContain('relative')
    expect(wrapper.find('h3 > a').classes()).toEqual(
      expect.arrayContaining(['after:absolute', 'after:inset-0'])
    )
  })

  // A link inside a link is invalid HTML: the browser splits the outer one, and
  // the server-rendered page no longer matches what Vue hydrates.
  it('keeps the links in #actions outside the profile link', () => {
    const wrapper = mountCard({ to: PROFILE }, { actions: `<a href="${EMAIL}">Email</a>` })

    expect(wrapper.find('a a').exists()).toBe(false)
    // Tab order: the profile first, then the email.
    expect(hrefs(wrapper)).toEqual([PROFILE, EMAIL])
  })

  it('raises what is in #actions above the stretched link', () => {
    const linked = mountCard({ to: PROFILE }, { actions: `<a href="${EMAIL}">Email</a>` })
    const actions = linked.find(`a[href="${EMAIL}"]`).element.parentElement!
    expect([...actions.classList]).toEqual(expect.arrayContaining(['*:relative', '*:z-10']))

    // Nothing to rise above in a card that is not a link.
    const plain = mountCard({}, { actions: `<a href="${EMAIL}">Email</a>` })
    const plainActions = plain.find(`a[href="${EMAIL}"]`).element.parentElement!
    expect([...plainActions.classList]).not.toContain('*:z-10')
  })
})
