import { describe, it, expect } from 'vitest'
import {
  BURST_MAX_SECONDS,
  BURST_PIECES,
  BURST_PIECES_LOW_POWER,
  BURST_SPREAD_SECONDS,
  CONFETTI_COLORS,
  CONFETTI_SHAPE_SHARES,
  STAR_COLORS,
  MAX_PIECES,
  MAX_PIECES_LOW_POWER,
  MIN_PIECES,
  burstCount,
  confettiCount,
  createBurstPiece,
  createPiece,
  drawPiece,
  stepPieces,
  type ConfettiContext,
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
  shape: 'rect',
  speed: 50,
  drift: 0,
  phase: 0,
  rotation: 0,
  spin: 0,
  delay: 0,
  ...overrides
})

/** A seeded stand-in for Math.random (mulberry32), for counting shapes. */
function seeded(seed: number): () => number {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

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

describe('confetti shapes', () => {
  it('mixes rectangles, streamers and stars, about 60/25/15', () => {
    expect(CONFETTI_SHAPE_SHARES).toEqual({ rect: 0.6, streamer: 0.25, star: 0.15 })
    const random = seeded(42)
    const counts = { rect: 0, streamer: 0, star: 0 }
    const total = 4000
    for (let i = 0; i < total; i++) counts[createBurstPiece(1000, 800, random).shape]++
    expect(counts.rect / total).toBeCloseTo(0.6, 1)
    expect(counts.streamer / total).toBeCloseTo(0.25, 1)
    expect(counts.star / total).toBeCloseTo(0.15, 1)
  })

  it('makes stars black or gold only, like the star on the flag', () => {
    expect([...STAR_COLORS]).toEqual(['#000000', '#FCD116'])
    const random = seeded(7)
    let stars = 0
    for (let i = 0; i < 2000; i++) {
      const made = createPiece(1000, 800, random)
      if (made.shape !== 'star') continue
      stars++
      expect(STAR_COLORS).toContain(made.color)
    }
    expect(stars).toBeGreaterThan(0)
  })

  it('makes streamers long and thin: 2–3 px by 14–22 px', () => {
    const random = seeded(3)
    let streamers = 0
    for (let i = 0; i < 2000; i++) {
      const made = createBurstPiece(1000, 800, random)
      if (made.shape !== 'streamer') continue
      streamers++
      expect(made.width).toBeGreaterThanOrEqual(2)
      expect(made.width).toBeLessThanOrEqual(3)
      expect(made.height).toBeGreaterThanOrEqual(14)
      expect(made.height).toBeLessThanOrEqual(22)
    }
    expect(streamers).toBeGreaterThan(0)
  })

  it('keeps the rectangles in every flag colour', () => {
    const random = seeded(11)
    const colours = new Set<string>()
    for (let i = 0; i < 2000; i++) {
      const made = createPiece(1000, 800, random)
      if (made.shape === 'rect') colours.add(made.color)
    }
    expect([...colours].sort()).toEqual([...CONFETTI_COLORS].sort())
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
      for (const value of [0, 0.5, 0.7, 0.999]) {
        expect(burstSeconds(width, height, always(value))).toBeLessThanOrEqual(BURST_MAX_SECONDS)
      }
      expect(burstSeconds(width, height, seeded(width))).toBeLessThanOrEqual(BURST_MAX_SECONDS)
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

describe('drawPiece', () => {
  /** A canvas context that records what is drawn. */
  function recorder() {
    const calls: string[] = []
    const record =
      (name: string) =>
      (..._args: unknown[]) => {
        calls.push(name)
      }
    const context = {
      calls,
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      lineCap: 'butt',
      save: record('save'),
      restore: record('restore'),
      translate: record('translate'),
      rotate: record('rotate'),
      scale: record('scale'),
      beginPath: record('beginPath'),
      moveTo: record('moveTo'),
      lineTo: record('lineTo'),
      quadraticCurveTo: record('quadraticCurveTo'),
      closePath: record('closePath'),
      fill: record('fill'),
      stroke: record('stroke'),
      fillRect: record('fillRect')
    }
    return context as unknown as ConfettiContext & { calls: string[] }
  }

  it('fills a rectangle for the paper pieces', () => {
    const context = recorder()
    drawPiece(context, piece())
    expect(context.calls).toContain('fillRect')
    expect(context.fillStyle).toBe(CONFETTI_COLORS[0])
  })

  it('strokes a streamer as a curve, as wide as the piece', () => {
    const context = recorder()
    drawPiece(context, piece({ shape: 'streamer', width: 2.5, height: 18, phase: 1 }))
    expect(context.calls).toEqual(expect.arrayContaining(['quadraticCurveTo', 'stroke']))
    expect(context.calls).not.toContain('fillRect')
    expect(context.lineWidth).toBe(2.5)
  })

  it('fills a five-pointed star', () => {
    const context = recorder()
    drawPiece(context, piece({ shape: 'star', width: 12, height: 12, color: STAR_COLORS[1] }))
    expect(context.calls.filter((name) => name === 'lineTo')).toHaveLength(9)
    expect(context.calls).toContain('fill')
    expect(context.fillStyle).toBe('#FCD116')
  })

  it('draws nothing for a piece still waiting to launch', () => {
    const context = recorder()
    drawPiece(context, piece({ delay: 0.5 }))
    expect(context.calls).toEqual([])
  })
})
