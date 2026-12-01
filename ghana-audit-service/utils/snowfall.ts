/**
 * Falling snow for the seasonal theme (components/seasonal/Snowfall.vue): how
 * many flakes there are and how they move, kept apart from the canvas so it
 * can be tested.
 */
export interface Flake {
  x: number
  y: number
  /** px */
  radius: number
  /** px per second, downwards */
  speed: number
  /** Widest side-to-side sway, px per second */
  drift: number
  /** Where the flake is in its sway, radians */
  phase: number
  opacity: number
}

/** Screen area (px²) per flake. */
const AREA_PER_FLAKE = 16_000
export const MIN_FLAKES = 10
export const MAX_FLAKES = 70
/** Phones and low-core devices. */
export const MAX_FLAKES_LOW_POWER = 30
/** Longest stretch moved at once, so a tab coming back doesn't make the snow jump. */
export const MAX_STEP_SECONDS = 0.1

export function flakeCount(width: number, height: number, lowPower: boolean): number {
  const wanted = Math.round((width * height) / AREA_PER_FLAKE)
  return Math.max(MIN_FLAKES, Math.min(lowPower ? MAX_FLAKES_LOW_POWER : MAX_FLAKES, wanted))
}

/** A new flake somewhere on screen, or just above the top edge (`fromTop`). */
export function createFlake(
  width: number,
  height: number,
  random: () => number = Math.random,
  fromTop = false
): Flake {
  const radius = 1 + random() * 2.5 // 1–3.5 px
  return {
    x: random() * width,
    y: fromTop ? -radius - random() * 20 : random() * height,
    radius,
    speed: 20 + (radius - 1) * 14 + random() * 15, // 20–70 px/s, bigger falls faster
    drift: 6 + random() * 12,
    phase: random() * Math.PI * 2,
    opacity: 0.55 + random() * 0.4 // 0.55–0.95
  }
}

/** Move every flake on by `seconds`. A flake that leaves the bottom starts again above the top. */
export function stepFlakes(
  flakes: Flake[],
  seconds: number,
  width: number,
  height: number,
  random: () => number = Math.random
): void {
  const dt = Math.min(Math.max(seconds, 0), MAX_STEP_SECONDS)
  for (let i = 0; i < flakes.length; i++) {
    const flake = flakes[i]
    flake.phase += dt * 0.8
    flake.y += flake.speed * dt
    flake.x += Math.sin(flake.phase) * flake.drift * dt
    if (flake.x < -flake.radius) flake.x += width + flake.radius * 2
    else if (flake.x > width + flake.radius) flake.x -= width + flake.radius * 2
    if (flake.y - flake.radius > height) flakes[i] = createFlake(width, height, random, true)
  }
}
