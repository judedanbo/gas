/**
 * Confetti for the seasonal theme (components/seasonal/Confetti.vue): pieces in
 * the Ghana flag colours, either a short burst when a visitor arrives or a
 * fall the whole time. The numbers, kept apart from the canvas so they can be
 * tested.
 */

/** Ghana's flag: red, gold and green, and the black of the star. */
export const CONFETTI_COLORS = ['#CE1126', '#FCD116', '#006B3F', '#000000'] as const

export interface ConfettiPiece {
  x: number
  y: number
  /** px */
  width: number
  height: number
  color: string
  /** px per second, downwards */
  speed: number
  /** Widest side-to-side sway, px per second */
  drift: number
  /** Where the piece is in its sway (and its flutter), radians */
  phase: number
  /** radians */
  rotation: number
  /** radians per second */
  spin: number
  /** Seconds before it starts to fall: a burst launches its pieces in turn. */
  delay: number
}

// ── The continuous fall ────────────────────────────────────────────────────

/** Screen area (px²) per piece: a little sparser than the snow. */
const AREA_PER_PIECE = 24_000
export const MIN_PIECES = 10
export const MAX_PIECES = 45
/** Phones and low-core devices. */
export const MAX_PIECES_LOW_POWER = 20

// ── The burst ──────────────────────────────────────────────────────────────

export const BURST_PIECES = 120
export const BURST_PIECES_LOW_POWER = 60
/** Every piece of a burst is launched within this time… */
export const BURST_SPREAD_SECONDS = 1.2
/** …and falls off the screen within 2.2–2.8 s of its launch… */
const BURST_FALL_SECONDS = { min: 2.2, max: 2.8 }
/**
 * …so a burst is over within this time on any screen. WCAG 2.2.2 asks for a
 * way to pause moving content that lasts more than five seconds; a burst
 * never does. The component also stops at this time, whatever has happened.
 */
export const BURST_MAX_SECONDS = 4.5

/** Longest stretch moved at once, so a tab coming back doesn't make the confetti jump. */
export const MAX_STEP_SECONDS = 0.1

export function confettiCount(width: number, height: number, lowPower: boolean): number {
  const wanted = Math.round((width * height) / AREA_PER_PIECE)
  return Math.max(MIN_PIECES, Math.min(lowPower ? MAX_PIECES_LOW_POWER : MAX_PIECES, wanted))
}

export function burstCount(lowPower: boolean): number {
  return lowPower ? BURST_PIECES_LOW_POWER : BURST_PIECES
}

function pieceShape(random: () => number) {
  return {
    width: 6 + random() * 6, // 6–12 px
    height: 3 + random() * 3, // 3–6 px
    color: CONFETTI_COLORS[Math.floor(random() * CONFETTI_COLORS.length)],
    drift: 10 + random() * 20,
    phase: random() * Math.PI * 2,
    rotation: random() * Math.PI * 2,
    spin: (random() - 0.5) * 6
  }
}

/** A piece of the continuous fall: somewhere on screen, or just above the top edge (`fromTop`). */
export function createPiece(
  width: number,
  height: number,
  random: () => number = Math.random,
  fromTop = false
): ConfettiPiece {
  const shape = pieceShape(random)
  return {
    ...shape,
    x: random() * width,
    y: fromTop ? -shape.width - random() * 20 : random() * height,
    speed: 40 + random() * 50, // 40–90 px/s: gentle
    delay: 0
  }
}

/**
 * A piece of a burst: above the top edge, launched within BURST_SPREAD_SECONDS
 * and falling fast enough to clear the screen within BURST_FALL_SECONDS of its
 * launch, whatever the screen's height.
 */
export function createBurstPiece(
  width: number,
  height: number,
  random: () => number = Math.random
): ConfettiPiece {
  const shape = pieceShape(random)
  const y = -shape.width - random() * 30
  const fallSeconds =
    BURST_FALL_SECONDS.min + random() * (BURST_FALL_SECONDS.max - BURST_FALL_SECONDS.min)
  return {
    ...shape,
    x: random() * width,
    y,
    speed: (height - y + shape.width) / fallSeconds,
    delay: random() * BURST_SPREAD_SECONDS
  }
}

/**
 * Move every piece on by `seconds` and return how many are still falling or
 * waiting to. In the continuous fall (`respawn`) a piece that leaves the bottom
 * starts again above the top; in a burst it is gone, and a burst is over when
 * this returns 0.
 */
export function stepPieces(
  pieces: ConfettiPiece[],
  seconds: number,
  width: number,
  height: number,
  options: { respawn: boolean },
  random: () => number = Math.random
): number {
  const dt = Math.min(Math.max(seconds, 0), MAX_STEP_SECONDS)
  let active = 0
  for (let i = 0; i < pieces.length; i++) {
    const piece = pieces[i]
    if (piece.delay > 0) {
      piece.delay = Math.max(0, piece.delay - dt)
      active++
      continue
    }
    // Its longest side, so a turning piece is fully off screen before it counts as gone.
    const size = Math.max(piece.width, piece.height)
    if (piece.y - size <= height) {
      piece.phase += dt * 3
      piece.rotation += piece.spin * dt
      piece.y += piece.speed * dt
      piece.x += Math.sin(piece.phase) * piece.drift * dt
      if (piece.x < -size) piece.x += width + size * 2
      else if (piece.x > width + size) piece.x -= width + size * 2
    }
    if (piece.y - size <= height) {
      active++
    } else if (options.respawn) {
      pieces[i] = createPiece(width, height, random, true)
      active++
    }
  }
  return active
}
