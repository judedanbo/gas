import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { computed, onBeforeUnmount, onMounted, onUnmounted, ref, watch, type Component } from 'vue'
import AppHeader from '~/components/common/AppHeader.vue'
import MobileMenu from '~/components/common/MobileMenu.vue'
import ErrorPage from '~/error.vue'
import type { ContactEmail, ContactPhone } from '~/utils/officeContact'

/**
 * The bar above the header, the mobile menu and the error page each have room
 * for one phone number and one email address: the head office's first of
 * each (/admin/offices, through useSiteContact()). None of them may show
 * details of its own, and each leaves out what the office has not entered.
 */
const PHONE: ContactPhone = { display: '0302 000 111', href: 'tel:0302000111' }
const EMAIL: ContactEmail = { display: 'head@audit.gov.gh', href: 'mailto:head@audit.gov.gh' }

const primaryPhone = ref<ContactPhone | null>(PHONE)
const primaryEmail = ref<ContactEmail | null>(EMAIL)

vi.stubGlobal('ref', ref)
vi.stubGlobal('computed', computed)
vi.stubGlobal('watch', watch)
vi.stubGlobal('onMounted', onMounted)
vi.stubGlobal('onUnmounted', onUnmounted)
vi.stubGlobal('onBeforeUnmount', onBeforeUnmount)
vi.stubGlobal('useSiteContact', () => ({ primaryPhone, primaryEmail }))
vi.stubGlobal('useLocalePath', () => (path: string) => path)
vi.stubGlobal('useI18n', () => ({ t: (key: string) => key }))
vi.stubGlobal('useState', (_key: string, init: () => unknown) => ref(init()))
vi.stubGlobal('useRoute', () => ({ path: '/' }))
vi.stubGlobal('useFocusTrap', vi.fn())
// The header's seasonal theme: none live.
vi.stubGlobal('useSeasonalTheme', () => ({
  greeting: ref(null),
  hasDecorations: ref(false),
  showLights: ref(false),
  animateLights: ref(false),
  showBunting: ref(false),
  toggle: ref({
    icon: 'heroicons:sparkles',
    labelKey: 'seasonal.effects',
    turnOffKey: 'seasonal.turnOff',
    turnOnKey: 'seasonal.turnOn'
  })
}))

const global = {
  mocks: { $t: (key: string) => key },
  stubs: {
    UiIconText: { template: '<span><slot /></span>' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
    Icon: true,
    CommonAccessibilityControls: true,
    CommonLanguageSwitcher: true,
    CommonAppNavigation: true,
    CommonMobileMenu: true,
    SearchCommandPalette: true
  }
}

const surfaces: { name: string; component: Component; props?: Record<string, unknown> }[] = [
  { name: 'the bar above the header', component: AppHeader },
  { name: 'the mobile menu', component: MobileMenu },
  {
    name: 'the error page',
    component: ErrorPage,
    props: { error: { statusCode: 404, message: 'Page not found' } }
  }
]

/** The phone and email links a surface shows, as [href, text] pairs. */
function contactLinks(surface: (typeof surfaces)[number]) {
  const wrapper = mount(surface.component, { props: surface.props, global })
  const links = wrapper
    .findAll('a')
    .map((link) => [link.attributes('href') ?? '', link.text()])
    .filter(([href]) => /^(tel|mailto):/.test(href))
  return { wrapper, links }
}

describe.each(surfaces)('$name', (surface) => {
  beforeEach(() => {
    primaryPhone.value = PHONE
    primaryEmail.value = EMAIL
  })

  it("links the head office's first phone number and email address", () => {
    const { links } = contactLinks(surface)
    expect(links).toHaveLength(2)
    expect(links).toContainEqual(['tel:0302000111', '0302 000 111'])
    expect(links).toContainEqual(['mailto:head@audit.gov.gh', 'head@audit.gov.gh'])
  })

  it('shows no phone number when the head office has none', () => {
    primaryPhone.value = null
    expect(contactLinks(surface).links).toEqual([['mailto:head@audit.gov.gh', 'head@audit.gov.gh']])
  })

  it('shows no email address when the head office has none', () => {
    primaryEmail.value = null
    expect(contactLinks(surface).links).toEqual([['tel:0302000111', '0302 000 111']])
  })

  it('follows the head office when it changes', async () => {
    const { wrapper } = contactLinks(surface)
    primaryPhone.value = { display: '0302 999 999', href: 'tel:0302999999' }
    await wrapper.vm.$nextTick()
    expect(wrapper.find('a[href^="tel:"]').text()).toBe('0302 999 999')
    expect(wrapper.find('a[href="tel:0302000111"]').exists()).toBe(false)
  })
})

describe('with neither a phone number nor an email address', () => {
  beforeEach(() => {
    primaryPhone.value = null
    primaryEmail.value = null
  })

  it('the error page does not ask visitors to contact nobody', () => {
    const { wrapper, links } = contactLinks(surfaces[2])
    expect(links).toEqual([])
    expect(wrapper.text()).not.toContain('Contact us at')
  })

  it('the mobile menu keeps its link to the apps', () => {
    const { wrapper, links } = contactLinks(surfaces[1])
    expect(links).toEqual([])
    expect(wrapper.find('a[href="/apps"]').exists()).toBe(true)
  })

  it('the header bar keeps the controls on its right', () => {
    const { wrapper, links } = contactLinks(surfaces[0])
    expect(links).toEqual([])
    expect(wrapper.find('a[href="/apps"]').text()).toBe('apps.navLabel')
  })
})
