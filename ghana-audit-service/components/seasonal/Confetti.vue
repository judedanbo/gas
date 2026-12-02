<template>
  <canvas
    ref="canvas"
    aria-hidden="true"
    :data-testid="mode === 'burst' ? 'seasonal-confetti-burst' : 'seasonal-confetti'"
    class="pointer-events-none print:hidden"
    :class="contained ? 'absolute inset-0 h-full w-full' : 'fixed inset-0 z-seasonal h-full w-full'"
  />
</template>

<script setup lang="ts">
  import {
    BURST_MAX_SECONDS,
    burstCount,
    confettiCount,
    createBurstPiece,
    createPiece,
    stepPieces,
    type ConfettiPiece
  } from '~/utils/confetti'

  /**
   * Confetti in the Ghana flag colours (seasonal theme). Decorative: hidden from
   * screen readers, ignores the pointer, never printed. Mount it only when
   * motion is allowed — useSeasonalTheme() decides; the global
   * prefers-reduced-motion CSS rule does not reach a canvas.
   *
   * - `burst`: a few seconds of confetti, then `done` (at the latest after
   *   BURST_MAX_SECONDS, under the 5 s after which WCAG 2.2.2 asks for a pause
   *   control). The parent unmounts it then.
   * - `continuous`: a gentle fall the whole time, like the snow.
   *
   * `contained` fills the parent (the admin preview) instead of the window. At
   * most 30 frames a second, paused while the tab is hidden; the numbers are in
   * utils/confetti.ts.
   */
  const props = withDefaults(
    defineProps<{ mode?: 'burst' | 'continuous'; contained?: boolean }>(),
    { mode: 'continuous', contained: false }
  )
  const emit = defineEmits<{ done: [] }>()

  const canvas = ref<HTMLCanvasElement | null>(null)
  const visibility = useDocumentVisibility()

  let context: CanvasRenderingContext2D | null = null
  let pieces: ConfettiPiece[] = []
  let width = 0
  let height = 0
  let burstSeconds = 0
  let finished = false

  function lowPower(): boolean {
    return (
      (navigator.hardwareConcurrency || 8) <= 4 || window.matchMedia('(pointer: coarse)').matches
    )
  }

  function fill() {
    pieces =
      props.mode === 'burst'
        ? Array.from({ length: burstCount(lowPower()) }, () => createBurstPiece(width, height))
        : Array.from({ length: confettiCount(width, height, lowPower()) }, () =>
            createPiece(width, height)
          )
  }

  function resize() {
    const element = canvas.value
    if (!element) return
    // The canvas's own box — not 100vw, which includes the scrollbar.
    const box = element.getBoundingClientRect()
    if (!box.width || !box.height) return
    const ratio = Math.min(window.devicePixelRatio || 1, 2)
    const firstSize = width === 0
    width = box.width
    height = box.height
    element.width = Math.round(width * ratio)
    element.height = Math.round(height * ratio)
    context = element.getContext('2d')
    context?.setTransform(ratio, 0, 0, ratio, 0, 0)
    // A burst is filled once; the continuous fall follows the screen size.
    const wanted = confettiCount(width, height, lowPower())
    if (firstSize || (props.mode === 'continuous' && pieces.length !== wanted)) fill()
  }

  function draw() {
    if (!context) return
    context.clearRect(0, 0, width, height)
    for (const piece of pieces) {
      if (piece.delay > 0) continue
      context.save()
      context.translate(piece.x, piece.y)
      context.rotate(piece.rotation)
      // The piece turns over as it falls.
      context.scale(1, Math.cos(piece.phase))
      context.fillStyle = piece.color
      context.fillRect(-piece.width / 2, -piece.height / 2, piece.width, piece.height)
      context.restore()
    }
  }

  function finish() {
    if (finished) return
    finished = true
    pause()
    context?.clearRect(0, 0, width, height)
    emit('done')
  }

  const { pause, resume } = useRafFn(
    ({ delta }) => {
      const seconds = delta / 1000
      if (props.mode === 'burst') {
        burstSeconds += seconds
        const falling = stepPieces(pieces, seconds, width, height, { respawn: false })
        draw()
        if (falling === 0 || burstSeconds >= BURST_MAX_SECONDS) finish()
      } else {
        stepPieces(pieces, seconds, width, height, { respawn: true })
        draw()
      }
    },
    { fpsLimit: 30, immediate: false }
  )

  const resizeSoon = useDebounceFn(resize, 200)
  useResizeObserver(canvas, () => {
    void resizeSoon()
  })

  watch(visibility, (state) => {
    if (finished) return
    if (state === 'hidden') pause()
    else resume()
  })

  onMounted(() => {
    resize()
    if (visibility.value !== 'hidden') resume()
  })
</script>
