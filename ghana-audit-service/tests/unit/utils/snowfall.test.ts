import { describe, it, expect } from 'vitest'
import {
  MAX_FLAKES,
  MAX_FLAKES_LOW_POWER,
  MIN_FLAKES,
  createFlake,
  flakeCount,
  stepFlakes,
  type Flake
} from '../../../utils/snowfall'

/** A repeatable stand-in for Math.random. */
const always = (value: number) => () => value

const flake = (overrides: Partial<Flake> = {}): Flake => ({
  x: 100,
  y: 100,
  radius: 2,
  speed: 50,
  drift: 0,
  phase: 0,
  opacity: 1,
  ...overrides
})

describe('flakeCount', () => {
  it('gives one flake per 16,000 px² of screen', () => {
    expect(flakeCount(800, 600, false)).toBe(30)
  })

  it('caps big screens, and low-power devices lower', () => {
    expect(flakeCount(2560, 1440, false)).toBe(MAX_FLAKES)
    expect(flakeCount(2560, 1440, true)).toBe(MAX_FLAKES_LOW_POWER)
  })

  it('keeps a few flakes on tiny screens', () => {
    expect(flakeCount(320, 200, false)).toBe(MIN_FLAKES)
  })
})

describe('createFlake', () => {
  it('stays within the ranges in the spec; bigger flakes fall faster', () => {
    const small = createFlake(1000, 800, always(0))
    const big = createFlake(1000, 800, always(0.999))
    expect(small.radius).toBe(1)
    expect(big.radius).toBeLessThanOrEqual(3.5)
    expect(small.speed).toBe(20)
    expect(big.speed).toBeLessThanOrEqual(70)
    expect(big.speed).toBeGreaterThan(small.speed)
    expect(small.opacity).toBeCloseTo(0.55)
    expect(big.opacity).toBeLessThanOrEqual(0.95)
  })

  it('starts above the top edge when asked', () => {
    expect(createFlake(1000, 800, always(0.5), true).y).toBeLessThan(0)
  })
})

describe('stepFlakes', () => {
  it('moves flakes down by speed × time', () => {
    const flakes = [flake()]
    stepFlakes(flakes, 0.1, 1000, 800)
    expect(flakes[0].y).toBeCloseTo(105)
  })

  it('moves at most a tenth of a second at once (a tab coming back)', () => {
    const flakes = [flake()]
    stepFlakes(flakes, 5, 1000, 800)
    expect(flakes[0].y).toBeCloseTo(105)
  })

  it('starts a flake again above the top once it has left the bottom', () => {
    const flakes = [flake({ y: 805 })]
    stepFlakes(flakes, 0.1, 1000, 800, always(0.5))
    expect(flakes[0].y).toBeLessThan(0)
  })

  it('wraps a flake that drifts off one side to the other', () => {
    const flakes = [flake({ x: -2.5, drift: 0 })]
    stepFlakes(flakes, 0.1, 1000, 800)
    expect(flakes[0].x).toBeGreaterThan(1000)
  })
})
