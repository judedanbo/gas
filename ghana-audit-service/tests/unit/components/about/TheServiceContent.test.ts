import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { computed } from 'vue'
import TheServiceContent from '~/components/about/TheServiceContent.vue'
import {
  defaultTheServiceContent,
  emptyTheServiceContent,
  type TheServiceContent as Content
} from '~/utils/theServicePage'
import { SITE_DOCUMENTS } from '~/utils/siteDocuments'

// The component relies on Nuxt auto-imports; provide them as globals.
vi.stubGlobal('computed', computed)
vi.stubGlobal('useLocalePath', () => (path: string) => `/ak${path}`)

const stats = [
  { section: 'about_service' as const, statKey: 'mmdas', value: 261, label: 'MMDAs', suffix: '' }
]

function mountPage(content: Content, props: Record<string, unknown> = {}) {
  return mount(TheServiceContent, {
    props: { content, ...props },
    global: {
      mocks: { $t: (key: string) => key },
      stubs: {
        Icon: { template: '<i />' },
        NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
        UiSectionHeader: {
          props: ['title', 'description'],
          template:
            '<header><h2>{{ title }}</h2><p v-if="description">{{ description }}</p></header>'
        },
        UiCheckList: {
          props: ['items'],
          template: '<ul><li v-for="item in items" :key="item">{{ item }}</li></ul>'
        },
        UiInfoCard: { props: ['title'], template: '<div><h3>{{ title }}</h3></div>' },
        UiStatGrid: {
          props: ['stats'],
          template: '<dl><dt v-for="stat in stats" :key="stat.label">{{ stat.label }}</dt></dl>'
        },
        UiBaseImage: { props: ['src', 'alt'], template: '<img :src="src" :alt="alt" />' }
      }
    }
  })
}

function headings(wrapper: ReturnType<typeof mountPage>): string[] {
  return wrapper.findAll('h2').map((heading) => heading.text())
}

describe('AboutTheServiceContent', () => {
  it('lays out the built-in page under one h1', () => {
    const wrapper = mountPage(defaultTheServiceContent(), { stats })

    expect(wrapper.findAll('h1').map((h) => h.text())).toEqual(['The Service'])
    expect(headings(wrapper)).toEqual([
      'Our Story',
      'Our Historical Journey',
      'Core Functions',
      'Types of Audits We Conduct',
      'Our Audit Universe',
      'Our Independence',
      'Strategic Direction'
    ])
    // The timeline is an ordered list of its milestones.
    expect(wrapper.findAll('ol.timeline > li')).toHaveLength(10)
    expect(wrapper.text()).toContain('MMDAs')
    expect(wrapper.text()).toContain('Years of Service to Ghana')
  })

  it('leaves out every part that has nothing in it', () => {
    const content = { ...emptyTheServiceContent(), title: 'The Service' }
    const wrapper = mountPage(content)

    expect(wrapper.find('h1').text()).toBe('The Service')
    expect(wrapper.findAll('section')).toHaveLength(1) // the title band
    expect(headings(wrapper)).toEqual([])
  })

  it('shows the audit universe for its figures alone, and independence for its text alone', () => {
    const content = emptyTheServiceContent()
    content.universe.title = 'Our Audit Universe'
    content.independence.title = 'Our Independence'
    content.independence.intro = 'Guaranteed by the Constitution.'

    expect(headings(mountPage(content))).toEqual(['Our Independence'])
    expect(headings(mountPage(content, { stats }))).toEqual([
      'Our Audit Universe',
      'Our Independence'
    ])
  })

  it('sanitizes the introduction', () => {
    const content = defaultTheServiceContent()
    content.story.body = '<p>Since <strong>1910</strong></p><script>alert(1)</script>'
    const html = mountPage(content).html()

    expect(html).toContain('<strong>1910</strong>')
    expect(html).not.toContain('<script')
  })

  it('links the button to a page on this site in the visitor’s language', () => {
    const link = mountPage(defaultTheServiceContent()).find('a.btn-primary')
    expect(link.attributes('href')).toBe('/ak/publications/strategic-plan')
    expect(link.attributes('target')).toBeUndefined()
  })

  it('opens another website in a new tab, and says so', () => {
    const content = defaultTheServiceContent()
    content.strategy.linkUrl = 'https://tracker.audit.gov.gh'
    const link = mountPage(content).find('a.btn-primary')

    expect(link.attributes('href')).toBe('https://tracker.audit.gov.gh')
    expect(link.attributes('target')).toBe('_blank')
    expect(link.attributes('rel')).toBe('noopener noreferrer')
    expect(link.find('.sr-only').text()).toBe('apps.opensInNewTab')
  })

  it('has no button without both a text and a link', () => {
    const content = defaultTheServiceContent()
    content.strategy.linkUrl = ''
    expect(mountPage(content).find('a.btn-primary').exists()).toBe(false)
  })

  it('shows the cover of the Strategic Plan until a picture is uploaded', () => {
    const cover = SITE_DOCUMENTS.strategicPlan.cover
    const content = defaultTheServiceContent()
    const builtIn = mountPage(content).findAll('img')
    expect(builtIn).toHaveLength(1)
    expect(builtIn[0]?.attributes('src')).toBe(cover.url)
    expect(builtIn[0]?.attributes('alt')).toBe(cover.alt)

    content.strategy.imageUrl = '/uploads/images/plan.png'
    content.strategy.imageAlt = 'The strategic plan'
    const uploaded = mountPage(content).findAll('img')
    expect(uploaded).toHaveLength(1)
    expect(uploaded[0]?.attributes('src')).toBe('/uploads/images/plan.png')
    expect(uploaded[0]?.attributes('alt')).toBe('The strategic plan')
  })

  it('keeps the cover with the strategic direction: no section, no cover', () => {
    const content = defaultTheServiceContent()
    content.strategy = { ...emptyTheServiceContent().strategy, title: 'Strategic Direction' }
    expect(mountPage(content).find('img').exists()).toBe(false)
  })

  it('does not claim the h1 when embedded in the admin preview', () => {
    const wrapper = mountPage(defaultTheServiceContent(), { embedded: true })
    expect(wrapper.find('h1').exists()).toBe(false)
    expect(headings(wrapper)[0]).toBe('The Service')
  })
})
