<template>
  <canvas
    ref="canvas"
    aria-hidden="true"
    data-testid="seasonal-snow"
    class="pointer-events-none print:hidden"
    :class="contained ? 'absolute inset-0 h-full w-full' : 'fixed inset-0 z-seasonal h-full w-full'"
  />
</template>

<script setup lang="ts">
  import { createFlake, flakeCount, stepFlakes, type Flake } from '~/utils/snowfall'

  /**
   * Falling snow (seasonal theme). Decorative: hidden from screen readers,
   * ignores the pointer, never printed. Mount it only when motion is allowed —
   * useSeasonalTheme() decides; the global prefers-reduced-motion CSS rule does
   * not reach a canvas. `contained` fills the parent (the admin preview)
   * instead of the window.
   *
   * At most 30 frames a second, paused while the tab is hidden; the numbers
   * are in utils/snowfall.ts.
   */
  withDefaults(defineProps<{ contained?: boolean }>(), { contained: false })

  const canvas = ref<HTMLCanvasElement | null>(null)
  const colorMode = useColorMode()
  const visibility = useDocumentVisibility()

  let context: CanvasRenderingContext2D | null = null
  let flakes: Flake[] = []
  let width = 0
  let height = 0

  function lowPower(): boolean {
    return (
      (navigator.hardwareConcurrency || 8) <= 4 || window.matchMedia('(pointer: coarse)').matches
    )
  }

  function resize() {
    const element = canvas.value
    if (!element) return
    // The canvas's own box — not 100vw, which includes the scrollbar.
    const box = element.getBoundingClientRect()
    if (!box.width || !box.height) return
    const ratio = Math.min(window.devicePixelRatio || 1, 2)
    width = box.width
    height = box.height
    element.width = Math.round(width * ratio)
    element.height = Math.round(height * ratio)
    context = element.getContext('2d')
    context?.setTransform(ratio, 0, 0, ratio, 0, 0)
    const count = flakeCount(width, height, lowPower())
    if (flakes.length !== count) {
      flakes = Array.from({ length: count }, () => createFlake(width, height))
    }
  }

  function draw() {
    if (!context) return
    context.clearRect(0, 0, width, height)
    // White disappears on the white page: give it a faint edge in light mode.
    const edged = colorMode.value !== 'dark'
    context.fillStyle = '#ffffff'
    context.strokeStyle = 'rgba(100, 116, 139, 0.55)'
    context.lineWidth = 0.75
    for (const flake of flakes) {
      context.globalAlpha = flake.opacity
      context.beginPath()
      context.arc(flake.x, flake.y, flake.radius, 0, Math.PI * 2)
      context.fill()
      if (edged) context.stroke()
    }
    context.globalAlpha = 1
  }

  const { pause, resume } = useRafFn(
    ({ delta }) => {
      stepFlakes(flakes, delta / 1000, width, height)
      draw()
    },
    { fpsLimit: 30, immediate: false }
  )

  const resizeSoon = useDebounceFn(resize, 200)
  useResizeObserver(canvas, () => {
    void resizeSoon()
  })

  watch(visibility, (state) => (state === 'hidden' ? pause() : resume()))

  onMounted(() => {
    resize()
    if (visibility.value !== 'hidden') resume()
  })
</script>
