import { describe, it, expect, vi, afterEach } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import GalleryGrid from '~/components/media/GalleryGrid.vue'
import { useFocusTrap } from '~/composables/useFocusTrap'
import en from '~/i18n/locales/en.json'
import ak from '~/i18n/locales/ak.json'
import type { GalleryImage } from '~/types'

// The component relies on Nuxt auto-imports; provide them as globals.
vi.stubGlobal('ref', ref)
vi.stubGlobal('computed', computed)
vi.stubGlobal('watch', watch)
vi.stubGlobal('onMounted', onMounted)
vi.stubGlobal('onUnmounted', onUnmounted)
vi.stubGlobal('useFocusTrap', useFocusTrap)

/** The real English copy, so the test also proves every key the viewer uses exists. */
function t(key: string, params: Record<string, unknown> = {}): string {
  const message = key
    .split('.')
    .reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], en)
  if (typeof message !== 'string') throw new Error(`Missing message: ${key}`)
  return message.replace(/\{(\w+)\}/g, (_, name: string) => String(params[name]))
}

const ALBUM_TITLE = '2026 Thanksgiving Service'
const ALBUM_DESCRIPTION = 'Staff and management gave thanks at the Head Office forecourt.'

// As the API returns them: `alt` is the description, else the album's title.
const images: GalleryImage[] = [
  {
    id: '1',
    url: '/uploads/images/a.jpg',
    alt: 'The choir leading the opening hymn',
    description: 'The choir leading the opening hymn',
    uploadedAt: '2026-12-01'
  },
  { id: '2', url: '/uploads/images/b.jpg', alt: ALBUM_TITLE, uploadedAt: '2026-12-01' },
  { id: '3', url: '/uploads/images/c.jpg', alt: ALBUM_TITLE, uploadedAt: '2026-12-01' }
]

let wrapper: VueWrapper | undefined

function mountGrid(props: Record<string, unknown> = {}) {
  wrapper = mount(GalleryGrid, {
    attachTo: document.body,
    props: { images, albumTitle: ALBUM_TITLE, albumDescription: ALBUM_DESCRIPTION, ...props },
    global: {
      mocks: { $t: t },
      stubs: {
        Teleport: true,
        Icon: true,
        UiBaseImage: {
          name: 'UiBaseImage',
          props: ['src', 'alt', 'loading'],
          template: '<img :src="src" :alt="alt" :loading="loading" />'
        }
      }
    }
  })
  return wrapper
}

const thumbnails = (w: VueWrapper) => w.findAll('[data-testid="gallery-thumbnail"]')
const dialog = (w: VueWrapper) => w.find('[role="dialog"]')
const stage = (w: VueWrapper) => w.find('[data-testid="gallery-viewer-stage"]')
const captionText = (w: VueWrapper) => w.find('[data-testid="gallery-viewer-caption"]').text()
const counter = (w: VueWrapper) => w.find('[data-testid="gallery-viewer-counter"]')
const previous = (w: VueWrapper) => w.find('[data-testid="gallery-viewer-previous"]')
const next = (w: VueWrapper) => w.find('[data-testid="gallery-viewer-next"]')

async function open(w: VueWrapper, index: number) {
  await thumbnails(w)[index].trigger('click')
  await flushPromises()
}

async function press(key: string) {
  window.dispatchEvent(new KeyboardEvent('keydown', { key }))
  await flushPromises()
}

afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
  document.body.style.overflow = ''
})

describe('MediaGalleryGrid — thumbnails', () => {
  it('names each thumbnail by its place in the album, with its description if it has one', () => {
    const w = mountGrid()
    const labels = thumbnails(w).map((button) => button.attributes('aria-label'))

    expect(labels).toEqual([
      'View photo 1 of 3: The choir leading the opening hymn',
      'View photo 2 of 3',
      'View photo 3 of 3'
    ])
  })

  it('shows a description over a thumbnail only when the picture has one', () => {
    const w = mountGrid()
    const [described, plain] = thumbnails(w)

    expect(described.text()).toBe('The choir leading the opening hymn')
    // No file name, no album title, nothing.
    expect(plain.text()).toBe('')
  })

  it('keeps the viewer closed until a thumbnail is chosen', () => {
    const w = mountGrid()
    expect(dialog(w).exists()).toBe(false)
  })
})

describe('MediaGalleryGrid — viewer', () => {
  it('opens as a dialog named after the album, on the chosen picture', async () => {
    const w = mountGrid()
    await open(w, 1)

    expect(dialog(w).attributes('aria-modal')).toBe('true')
    expect(dialog(w).attributes('aria-label')).toBe(ALBUM_TITLE)
    expect(stage(w).find('img').attributes('src')).toBe('/uploads/images/b.jpg')
    expect(document.activeElement).toBe(dialog(w).element)
  })

  it('falls back to a generic name when the album title is unknown', async () => {
    const w = mountGrid({ albumTitle: undefined })
    await open(w, 0)

    expect(dialog(w).attributes('aria-label')).toBe('Photo viewer')
  })

  it('shows every picture on the same stage, scaled to fill it without cropping', async () => {
    const w = mountGrid()
    await open(w, 0)
    const stageElement = stage(w).element

    for (let index = 0; index < images.length; index++) {
      // One stage, sized by CSS alone — never by the picture in it.
      expect(stage(w).element).toBe(stageElement)
      expect(stage(w).attributes('style')).toBeUndefined()

      const img = stage(w).find('img')
      expect(img.attributes('src')).toBe(images[index].url)
      // Fills the stage in both directions (so a small picture is scaled up)…
      expect(img.classes()).toEqual(
        expect.arrayContaining(['absolute', 'inset-0', 'h-full', 'w-full'])
      )
      // …and is fitted, not cropped.
      expect(img.classes()).toContain('object-contain')
      expect(img.attributes('loading')).toBe('eager')

      await next(w).trigger('click')
    }
  })

  it("shows the picture's own description when it has one", async () => {
    const w = mountGrid()
    await open(w, 0)

    expect(captionText(w)).toBe('The choir leading the opening hymn')
  })

  it("shows only the album's description when the picture has none", async () => {
    const w = mountGrid()
    await open(w, 1)

    expect(captionText(w)).toBe(ALBUM_DESCRIPTION)
    // Nothing else is printed: no title line, no file name.
    expect(dialog(w).text()).toBe(`${ALBUM_DESCRIPTION}2 / 3Photo 2 of 3`)
  })

  it('shows no text when neither the picture nor the album is described', async () => {
    const w = mountGrid({ albumDescription: undefined })
    await open(w, 2)

    expect(captionText(w)).toBe('')
    expect(dialog(w).text()).toBe('3 / 3Photo 3 of 3')
  })

  it('never prints the text alternative under the picture', async () => {
    const w = mountGrid({
      albumDescription: undefined,
      images: [{ id: '9', url: '/uploads/images/x.jpg', alt: 'ALT ONLY', uploadedAt: '2026-12-01' }]
    })
    expect(w.text()).not.toContain('ALT ONLY')

    await open(w, 0)

    expect(dialog(w).text()).not.toContain('ALT ONLY')
    expect(stage(w).find('img').attributes('alt')).toBe('ALT ONLY')
  })

  it('gives a picture without any text alternative a generic one', async () => {
    const w = mountGrid({
      images: [{ id: '9', url: '/uploads/images/x.jpg', alt: '', uploadedAt: '2026-12-01' }]
    })
    await open(w, 0)

    expect(stage(w).find('img').attributes('alt')).toBe('Photo')
  })

  it('keeps the count, as "X / XX" with a spoken version for screen readers', async () => {
    const w = mountGrid()
    await open(w, 1)

    expect(counter(w).find('[aria-hidden="true"]').text()).toBe('2 / 3')
    expect(counter(w).find('.sr-only').text()).toBe('Photo 2 of 3')

    await next(w).trigger('click')
    expect(counter(w).find('[aria-hidden="true"]').text()).toBe('3 / 3')
  })

  it('announces a change of picture politely', async () => {
    const w = mountGrid()
    await open(w, 0)

    const live = w.find('figcaption')
    expect(live.attributes('aria-live')).toBe('polite')
    // Not atomic: an album description shared by every picture is not repeated.
    expect(live.attributes('aria-atomic')).toBeUndefined()
  })

  it('steps through the album with the buttons and stops at either end', async () => {
    const w = mountGrid()
    await open(w, 0)

    expect(previous(w).attributes('aria-disabled')).toBe('true')
    expect(next(w).attributes('aria-disabled')).toBeUndefined()

    await previous(w).trigger('click')
    expect(counter(w).text()).toContain('1 / 3')

    await next(w).trigger('click')
    await next(w).trigger('click')
    expect(counter(w).text()).toContain('3 / 3')
    // Still there, so focus is not dropped, but inert.
    expect(next(w).exists()).toBe(true)
    expect(next(w).attributes('aria-disabled')).toBe('true')

    await next(w).trigger('click')
    expect(counter(w).text()).toContain('3 / 3')
  })

  it('labels its controls', async () => {
    const w = mountGrid()
    await open(w, 1)

    expect(previous(w).attributes('aria-label')).toBe('Previous photo')
    expect(next(w).attributes('aria-label')).toBe('Next photo')
    expect(w.find('[data-testid="gallery-viewer-close"]').attributes('aria-label')).toBe(
      'Close photo viewer'
    )
  })

  it('has no previous/next buttons for an album of one', async () => {
    const w = mountGrid({ images: [images[0]] })
    await open(w, 0)

    expect(previous(w).exists()).toBe(false)
    expect(next(w).exists()).toBe(false)
    expect(counter(w).text()).toContain('1 / 1')
  })

  it('follows the arrow, Home and End keys', async () => {
    const w = mountGrid()
    await open(w, 0)

    await press('ArrowRight')
    expect(counter(w).text()).toContain('2 / 3')
    await press('End')
    expect(counter(w).text()).toContain('3 / 3')
    await press('ArrowRight')
    expect(counter(w).text()).toContain('3 / 3')
    await press('ArrowLeft')
    expect(counter(w).text()).toContain('2 / 3')
    await press('Home')
    expect(counter(w).text()).toContain('1 / 3')
  })

  it('closes on Escape, the close button and the backdrop, returning focus to the thumbnail', async () => {
    const w = mountGrid()
    const closers = [
      () => press('Escape'),
      () => w.find('[data-testid="gallery-viewer-close"]').trigger('click'),
      () => w.find('[data-testid="gallery-viewer-backdrop"]').trigger('click')
    ]

    for (const close of closers) {
      const thumbnail = thumbnails(w)[1]
      ;(thumbnail.element as HTMLElement).focus()
      await open(w, 1)
      expect(dialog(w).exists()).toBe(true)

      await close()
      await flushPromises()

      expect(dialog(w).exists()).toBe(false)
      expect(document.activeElement).toBe(thumbnail.element)
    }
  })

  it('ignores the keyboard while closed', async () => {
    const w = mountGrid()
    await press('ArrowRight')
    await open(w, 0)

    expect(counter(w).text()).toContain('1 / 3')
  })

  it('stops the page behind from scrolling while open', async () => {
    const w = mountGrid()
    await open(w, 0)
    expect(document.body.style.overflow).toBe('hidden')

    await press('Escape')
    expect(document.body.style.overflow).toBe('')
  })

  it('releases the page if it is removed while open', async () => {
    const w = mountGrid()
    await open(w, 0)

    w.unmount()
    wrapper = undefined

    expect(document.body.style.overflow).toBe('')
  })

  it('makes an overflowing description reachable from the keyboard', async () => {
    const w = mountGrid()
    await open(w, 0)
    const captionElement = w.find('[data-testid="gallery-viewer-caption"]')
    expect(captionElement.attributes('tabindex')).toBeUndefined()

    Object.defineProperty(captionElement.element, 'scrollHeight', {
      value: 400,
      configurable: true
    })
    Object.defineProperty(captionElement.element, 'clientHeight', { value: 48, configurable: true })
    window.dispatchEvent(new Event('resize'))
    await flushPromises()

    expect(captionElement.attributes('tabindex')).toBe('0')
  })
})

describe('gallery viewer copy', () => {
  it('exists in Akan for every English message, with the same placeholders', () => {
    const placeholders = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort()

    expect(Object.keys(ak.gallery).sort()).toEqual(Object.keys(en.gallery).sort())
    for (const [key, message] of Object.entries(en.gallery)) {
      const akan = (ak.gallery as Record<string, string>)[key]
      expect(akan.trim()).not.toBe('')
      expect(placeholders(akan)).toEqual(placeholders(message))
    }
  })
})
