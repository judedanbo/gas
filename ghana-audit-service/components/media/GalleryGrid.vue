<template>
  <div>
    <!-- Gallery Grid -->
    <div class="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
      <button
        v-for="(image, index) in images"
        :key="image.id"
        type="button"
        class="group relative aspect-square overflow-hidden rounded-lg bg-gray-100 dark:bg-gray-700"
        :aria-label="
          $t('gallery.viewPhoto', { current: index + 1, total: images.length }) +
          (image.description ? `: ${image.description}` : '')
        "
        data-testid="gallery-thumbnail"
        @click="openLightbox(index)"
      >
        <!-- The button's label says which photo this is, so the image adds nothing. -->
        <UiBaseImage
          :src="image.url"
          alt=""
          class="absolute inset-0 w-full h-full object-cover"
          loading="lazy"
        />

        <!-- Overlay -->
        <div
          class="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity flex items-center justify-center"
          aria-hidden="true"
        >
          <Icon name="heroicons:magnifying-glass-plus" class="w-10 h-10 text-white" />
        </div>

        <!-- The picture's own description, when it has one. Never the file name. -->
        <div
          v-if="image.description"
          class="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/80 to-transparent p-3 text-left text-white text-sm opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity"
          aria-hidden="true"
        >
          <span class="line-clamp-2">{{ image.description }}</span>
        </div>
      </button>
    </div>

    <!-- Viewer -->
    <Teleport to="body">
      <Transition name="gallery-viewer">
        <div
          v-if="lightboxOpen && currentImage"
          class="fixed inset-0 z-modal flex items-center justify-center p-4"
        >
          <!-- Backdrop -->
          <div
            class="absolute inset-0 bg-black/90"
            data-testid="gallery-viewer-backdrop"
            @click="closeLightbox"
          />

          <div
            ref="dialogRef"
            role="dialog"
            aria-modal="true"
            tabindex="-1"
            :aria-label="albumTitle || $t('gallery.viewer')"
            class="gallery-viewer relative flex max-h-full w-full flex-col overflow-hidden rounded-lg bg-gray-900 text-white shadow-2xl ring-1 ring-white/10 focus:outline-none"
          >
            <button
              type="button"
              :class="[controlClasses, 'right-2 top-2']"
              :aria-label="$t('gallery.close')"
              data-testid="gallery-viewer-close"
              @click="closeLightbox"
            >
              <Icon name="heroicons:x-mark" class="h-6 w-6" aria-hidden="true" />
            </button>

            <figure class="flex min-h-0 flex-col">
              <!--
                The stage is the same box for every picture (see the scoped CSS):
                each one is scaled to fit it, up as well as down, and is never
                cropped. A picture of another shape leaves the stage showing at
                its sides, or above and below.
              -->
              <div
                class="gallery-viewer-stage relative min-h-0 w-full bg-black"
                data-testid="gallery-viewer-stage"
              >
                <UiBaseImage
                  :key="currentImage.id"
                  :src="currentImage.url"
                  :alt="currentImage.alt || $t('gallery.photo')"
                  loading="eager"
                  class="absolute inset-0 h-full w-full object-contain"
                />

                <template v-if="images.length > 1">
                  <!--
                    At either end the button stays (aria-disabled) rather than
                    disappearing, so keyboard focus is not dropped on the page.
                  -->
                  <button
                    type="button"
                    :class="[
                      controlClasses,
                      'left-2 top-1/2 -translate-y-1/2',
                      isFirst && endClasses
                    ]"
                    :aria-label="$t('gallery.previous')"
                    :aria-disabled="isFirst ? 'true' : undefined"
                    data-testid="gallery-viewer-previous"
                    @click="prevImage"
                  >
                    <Icon name="heroicons:chevron-left" class="h-7 w-7" aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    :class="[
                      controlClasses,
                      'right-2 top-1/2 -translate-y-1/2',
                      isLast && endClasses
                    ]"
                    :aria-label="$t('gallery.next')"
                    :aria-disabled="isLast ? 'true' : undefined"
                    data-testid="gallery-viewer-next"
                    @click="nextImage"
                  >
                    <Icon name="heroicons:chevron-right" class="h-7 w-7" aria-hidden="true" />
                  </button>
                </template>
              </div>

              <!--
                A live region without aria-atomic: moving to another picture
                announces its number, and the text only when the text changed —
                an album description shared by every picture is said once.
              -->
              <figcaption
                class="gallery-viewer-strip flex flex-shrink-0 items-start gap-4 px-4 py-3"
                aria-live="polite"
              >
                <p
                  ref="captionRef"
                  class="gallery-viewer-caption max-h-full min-w-0 flex-1 overflow-y-auto whitespace-pre-line rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
                  :class="{ 'gallery-viewer-caption--more': captionScrolls && !captionAtEnd }"
                  :tabindex="captionScrolls ? 0 : undefined"
                  data-testid="gallery-viewer-caption"
                  @scroll="measureCaption"
                >
                  {{ caption }}
                </p>
                <p
                  class="gallery-viewer-caption flex-shrink-0 tabular-nums text-gray-300"
                  data-testid="gallery-viewer-counter"
                >
                  <span aria-hidden="true">{{ currentIndex + 1 }} / {{ images.length }}</span>
                  <span class="sr-only">
                    {{ $t('gallery.photoOf', { current: currentIndex + 1, total: images.length }) }}
                  </span>
                </p>
              </figcaption>
            </figure>
          </div>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
  import type { GalleryImage } from '~/types'
  import { photoCaption } from '~/utils/galleryPhotos'

  /**
   * An album's pictures as a grid of thumbnails, and the viewer a thumbnail
   * opens: one picture at a time on a stage that is the same size for every
   * picture — the size of the site's pop-ups (CommonSiteAnnouncement) — with
   * the picture's description underneath, or the album's when the picture has
   * none, and its place in the album ("3 / 24").
   */
  interface Props {
    images: GalleryImage[]
    /** Names the viewer for screen readers. */
    albumTitle?: string
    /** Shown under a picture that has no description of its own. */
    albumDescription?: string
  }

  const props = withDefaults(defineProps<Props>(), {
    albumTitle: undefined,
    albumDescription: undefined
  })

  const lightboxOpen = ref(false)
  const currentIndex = ref(0)
  const dialogRef = ref<HTMLElement | null>(null)

  const currentImage = computed(() => props.images[currentIndex.value])
  const isFirst = computed(() => currentIndex.value === 0)
  const isLast = computed(() => currentIndex.value >= props.images.length - 1)

  const caption = computed(() =>
    photoCaption(currentImage.value?.description, props.albumDescription)
  )

  // Round controls that sit on the picture: 44px targets, with a white focus
  // ring because the site's green outline does not show on a dark picture.
  const controlClasses =
    'absolute z-10 flex h-11 w-11 items-center justify-center rounded-full bg-black/70 text-white hover:bg-black focus:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-black'
  const endClasses = 'cursor-default opacity-40 hover:bg-black/70'

  function openLightbox(index: number) {
    currentIndex.value = index
    lightboxOpen.value = true
  }

  function closeLightbox() {
    lightboxOpen.value = false
  }

  function showImage(index: number) {
    currentIndex.value = Math.min(Math.max(index, 0), props.images.length - 1)
  }

  function prevImage() {
    showImage(currentIndex.value - 1)
  }

  function nextImage() {
    showImage(currentIndex.value + 1)
  }

  // Keep keyboard focus inside the viewer while it is open, starting on the
  // dialog itself so its name is announced, and hand it back to the thumbnail.
  useFocusTrap(dialogRef, { active: lightboxOpen, initialFocus: () => dialogRef.value })

  // The caption strip has a fixed height so the stage never moves. A long
  // description scrolls inside it, and a scrolling region must be reachable
  // from the keyboard — so it takes a tab stop, but only while it overflows.
  // Until its end is in view, its last line fades out to show there is more.
  const captionRef = ref<HTMLElement | null>(null)
  const captionScrolls = ref(false)
  const captionAtEnd = ref(true)

  function measureCaption() {
    const el = captionRef.value
    captionScrolls.value = !!el && el.scrollHeight > el.clientHeight + 1
    captionAtEnd.value = !el || el.scrollTop + el.clientHeight >= el.scrollHeight - 1
  }

  watch(
    [lightboxOpen, currentIndex, caption],
    () => {
      if (captionRef.value) captionRef.value.scrollTop = 0
      measureCaption()
    },
    { flush: 'post' }
  )

  function handleKeydown(event: KeyboardEvent) {
    if (!lightboxOpen.value) return
    if (event.key === 'Escape') closeLightbox()
    else if (event.key === 'ArrowLeft') prevImage()
    else if (event.key === 'ArrowRight') nextImage()
    else if (event.key === 'Home') showImage(0)
    else if (event.key === 'End') showImage(props.images.length - 1)
  }

  // Prevent the page behind from scrolling
  watch(lightboxOpen, (open) => {
    document.body.style.overflow = open ? 'hidden' : ''
  })

  // The album can change under an open viewer (a refetch): stay on a picture
  // that exists, and close when there are none left.
  watch(
    () => props.images.length,
    (length) => {
      if (length === 0) closeLightbox()
      else if (currentIndex.value > length - 1) currentIndex.value = length - 1
    }
  )

  onMounted(() => {
    window.addEventListener('keydown', handleKeydown)
    window.addEventListener('resize', measureCaption)
  })

  onUnmounted(() => {
    window.removeEventListener('keydown', handleKeydown)
    window.removeEventListener('resize', measureCaption)
    if (lightboxOpen.value) document.body.style.overflow = ''
  })
</script>

<style scoped>
  /*
   * Size. The viewer is the box the site's pop-ups open in
   * (CommonSiteAnnouncement), and every picture is shown on the same stage
   * inside it, so stepping through an album never changes the size of anything.
   *
   * - Wide screens: a 2:1 stage, 80% of the screen's width, unless that would
   *   make the viewer taller than 80% of the screen's height, in which case
   *   the height decides. Exactly the pop-up's rule.
   * - Small screens: the full width inside the page padding, up to 48rem, as
   *   long as the whole viewer still fits the screen's height. That is the
   *   lower bound everywhere, so the 80% rule never shrinks it on a phone.
   * - Upright screens (phones, tablets held upright): the stage is 4:3 instead.
   *   Nearly every picture in the gallery is 4:3, and on a narrow screen a 2:1
   *   stage would show it at half the width available.
   *
   * The caption strip under the stage has a fixed height — a whole number of
   * lines, more of them where lines are short — so the stage is the same with
   * or without a description. A longer description scrolls within the strip.
   */
  .gallery-viewer {
    /* Stage width ÷ height */
    --gallery-stage-ratio: 2;
    --gallery-caption-size: 1rem;
    --gallery-caption-line: 1.5rem;
    /* Two lines of description + the strip's padding (1.5rem) */
    --gallery-strip: calc(2 * var(--gallery-caption-line) + 1.5rem);

    max-width: max(
      min(48rem, var(--gallery-stage-ratio) * (100vh - 2rem - var(--gallery-strip))),
      min(80vw, var(--gallery-stage-ratio) * (80vh - var(--gallery-strip)))
    );
  }

  @media (orientation: portrait) {
    .gallery-viewer {
      --gallery-stage-ratio: 1.3333;
      --gallery-caption-size: 0.875rem;
      --gallery-caption-line: 1.25rem;
      /* Four lines of description + the strip's padding (1.5rem) */
      --gallery-strip: calc(4 * var(--gallery-caption-line) + 1.5rem);
    }
  }

  .gallery-viewer-stage {
    aspect-ratio: var(--gallery-stage-ratio);
  }

  .gallery-viewer-strip {
    height: var(--gallery-strip);
  }

  .gallery-viewer-caption {
    font-size: var(--gallery-caption-size);
    line-height: var(--gallery-caption-line);
  }

  .gallery-viewer-caption--more {
    mask-image: linear-gradient(
      to bottom,
      #000 calc(100% - var(--gallery-caption-line)),
      transparent
    );
  }

  .gallery-viewer-enter-active,
  .gallery-viewer-leave-active {
    transition: opacity 0.2s ease;
  }

  .gallery-viewer-enter-from,
  .gallery-viewer-leave-to {
    opacity: 0;
  }
</style>
