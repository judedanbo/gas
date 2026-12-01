import { describe, it, expect, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { computed, defineComponent, h, ref, Suspense } from 'vue'
import PublicationsPreview from '../../../../components/home/PublicationsPreview.vue'
import type { Publication } from '../../../../types'

// Nuxt auto-imports, resolved at setup time
vi.stubGlobal('computed', computed)
vi.stubGlobal('useLocaleDate', () => ({ formatDateShort: (d: string) => d }))

const data = ref<{ data: Publication[] } | null>(null)
vi.stubGlobal('useFetch', () => Promise.resolve({ data, pending: ref(false), error: ref(null) }))

const publication = (id: number, extra: Partial<Publication> = {}): Publication => ({
  id: String(id),
  title: `Publication ${id}`,
  slug: `publication-${id}`,
  type: 'bulletin',
  publishedAt: '2026-11-01',
  ...extra
})

// Renders what UiBaseImage was given, so the test can read it back
const BaseImageStub = {
  props: ['src', 'alt', 'fallbackIcon'],
  template: '<img data-test="cover" :data-src="src" :alt="alt" :data-icon="fallbackIcon" />'
}

async function mountPreview(publications: Publication[]) {
  data.value = { data: publications }
  const wrapper = mount(
    defineComponent({ render: () => h(Suspense, null, { default: () => h(PublicationsPreview) }) }),
    {
      global: {
        stubs: {
          NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
          UiBaseImage: BaseImageStub,
          UiSectionHeader: { template: '<header><slot name="action" /></header>' },
          UiBadge: { template: '<span><slot /></span>' },
          UiViewAllLink: true,
          UiInfoCard: true,
          Icon: true
        }
      }
    }
  )
  await flushPromises()
  return wrapper
}

describe('HomePublicationsPreview', () => {
  it('shows the cover of the latest publication on the featured card', async () => {
    const wrapper = await mountPreview([
      publication(1, { thumbnail: '/uploads/thumbnails/latest.jpg' }),
      publication(2, { thumbnail: '/img/publications/2nd.jpg' })
    ])

    const covers = wrapper.findAll('[data-test="cover"]')
    expect(covers[0].attributes('data-src')).toBe('/uploads/thumbnails/latest.jpg')
    // Decorative: the title next to it is the link's name
    expect(covers[0].attributes('alt')).toBe('')
    const link = covers[0].element.closest('a')!
    expect(link.getAttribute('href')).toBe('/publications/bulletins/publication-1')
    expect(link.getAttribute('tabindex')).toBe('-1')
    expect(link.getAttribute('aria-hidden')).toBe('true')
  })

  it('shows a thumbnail on every other card', async () => {
    const wrapper = await mountPreview([
      publication(1, { thumbnail: '/a.jpg' }),
      publication(2, { thumbnail: '/b.jpg' }),
      publication(3, { type: 'press-statement', thumbnail: '/c.jpg' }),
      publication(4, { thumbnail: '/d.jpg' }),
      publication(5, { thumbnail: '/e.jpg' })
    ])

    const covers = wrapper.findAll('[data-test="cover"]')
    expect(covers.map((c) => c.attributes('data-src'))).toEqual([
      '/a.jpg',
      '/b.jpg',
      '/c.jpg',
      '/d.jpg',
      '/e.jpg'
    ])
    expect(covers[2].element.closest('a')!.getAttribute('href')).toBe(
      '/publications/press-statements/publication-3'
    )
  })

  it('falls back to the type icon when a publication has no image', async () => {
    const wrapper = await mountPreview([
      publication(1, { type: 'press-statement' }),
      publication(2, { type: 'guideline' })
    ])

    const covers = wrapper.findAll('[data-test="cover"]')
    expect(covers).toHaveLength(2)
    expect(covers[0].attributes('data-src')).toBeUndefined()
    expect(covers[0].attributes('data-icon')).toBe('heroicons:newspaper')
    expect(covers[1].attributes('data-icon')).toBe('heroicons:clipboard-document-list')
  })
})
