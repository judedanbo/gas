import { describe, it, expect } from 'vitest'
import {
  BURST_MAX_SECONDS,
  BURST_PIECES,
  BURST_PIECES_LOW_POWER,
  BURST_SPREAD_SECONDS,
  CONFETTI_COLORS,
  MAX_PIECES,
  MAX_PIECES_LOW_POWER,
  MIN_PIECES,
  burstCount,
  confettiCount,
  createBurstPiece,
  createPiece,
  stepPieces,
  type ConfettiPiece
} from '../../../utils/confetti'

/** A repeatable stand-in for Math.random. */
const always = (value: number) => () => value

const piece = (overrides: Partial<ConfettiPiece> = {}): ConfettiPiece => ({
  x: 100,
  y: 100,
  width: 8,
  height: 4,
  color: CONFETTI_COLORS[0],
  speed: 50,
  drift: 0,
  phase: 0,
  rotation: 0,
  spin: 0,
  delay: 0,
  ...overrides
})

/** Run a burst to the end at 30 frames a second; returns how long it took. */
function burstSeconds(width: number, height: number, random: () => number): number {
  const pieces = Array.from({ length: 50 }, () => createBurstPiece(width, height, random))
  let elapsed = 0
  while (stepPieces(pieces, 1 / 30, width, height, { respawn: false }, random) > 0) {
    elapsed += 1 / 30
    if (elapsed > 60) break
  }
  return elapsed
}

describe('confettiCount', () => {
  it('gives one piece per 24,000 px² of screen for the continuous fall', () => {
    expect(confettiCount(1200, 600, false)).toBe(30)
  })

  it('caps big screens, and low-power devices lower', () => {
    expect(confettiCount(2560, 1440, false)).toBe(MAX_PIECES)
    expect(confettiCount(2560, 1440, true)).toBe(MAX_PIECES_LOW_POWER)
  })

  it('keeps a few pieces on tiny screens', () => {
    expect(confettiCount(320, 200, false)).toBe(MIN_PIECES)
  })
})

describe('burstCount', () => {
  it('halves the burst on low-power devices', () => {
    expect(burstCount(false)).toBe(BURST_PIECES)
    expect(burstCount(true)).toBe(BURST_PIECES_LOW_POWER)
  })
})

describe('createPiece', () => {
  it('uses only the flag colours', () => {
    for (const value of [0, 0.3, 0.6, 0.999]) {
      expect(CONFETTI_COLORS).toContain(createPiece(1000, 800, always(value)).color)
    }
  })

  it('falls gently in the continuous fall, starting above the top when asked', () => {
    const slow = createPiece(1000, 800, always(0))
    const fast = createPiece(1000, 800, always(0.999))
    expect(slow.speed).toBeGreaterThanOrEqual(40)
    expect(fast.speed).toBeLessThanOrEqual(90)
    expect(slow.delay).toBe(0)
    expect(createPiece(1000, 800, always(0.5), true).y).toBeLessThan(0)
  })
})

describe('createBurstPiece', () => {
  it('starts above the top edge, launched within the spread', () => {
    const late = createBurstPiece(1000, 800, always(0.999))
    expect(late.y).toBeLessThan(0)
    expect(late.delay).toBeLessThanOrEqual(BURST_SPREAD_SECONDS)
  })

  // WCAG 2.2.2 asks for a way to pause moving content that lasts more than 5 s.
  it('is over within BURST_MAX_SECONDS on any screen, so it stays under 5 seconds', () => {
    expect(BURST_MAX_SECONDS).toBeLessThan(5)
    for (const [width, height] of [
      [360, 640],
      [1280, 720],
      [1920, 1080],
      [2560, 1440]
    ]) {
      for (const value of [0, 0.5, 0.999]) {
        expect(burstSeconds(width, height, always(value))).toBeLessThanOrEqual(BURST_MAX_SECONDS)
      }
    }
  })
})

describe('stepPieces', () => {
  it('moves pieces down by speed × time and turns them', () => {
    const pieces = [piece({ spin: 2 })]
    stepPieces(pieces, 0.1, 1000, 800, { respawn: true })
    expect(pieces[0].y).toBeCloseTo(105)
    expect(pieces[0].rotation).toBeCloseTo(0.2)
  })

  it('moves at most a tenth of a second at once (a tab coming back)', () => {
    const pieces = [piece()]
    stepPieces(pieces, 5, 1000, 800, { respawn: true })
    expect(pieces[0].y).toBeCloseTo(105)
  })

  it('keeps a waiting piece still until its delay has passed', () => {
    const pieces = [piece({ delay: 0.15 })]
    stepPieces(pieces, 0.1, 1000, 800, { respawn: false })
    expect(pieces[0].y).toBe(100)
    stepPieces(pieces, 0.1, 1000, 800, { respawn: false })
    stepPieces(pieces, 0.1, 1000, 800, { respawn: false })
    expect(pieces[0].y).toBeGreaterThan(100)
  })

  it('starts a fallen piece again at the top in the continuous fall', () => {
    const pieces = [piece({ y: 810 })]
    expect(stepPieces(pieces, 0.1, 1000, 800, { respawn: true }, always(0.5))).toBe(1)
    expect(pieces[0].y).toBeLessThan(0)
  })

  it('counts a fallen piece as gone in a burst', () => {
    const pieces = [piece({ y: 810 }), piece({ y: 100 })]
    expect(stepPieces(pieces, 0.1, 1000, 800, { respawn: false })).toBe(1)
  })
})
