import { describe, it, expect } from 'vitest'
import {
  MAP_TILE_SIZE,
  coordinateProblem,
  formatCoordinate,
  isInGhana,
  mapLinkUrl,
  parseCoordinate,
  splitCoordinatePair,
  tilesAround,
  toCoordinates,
  worldPixel
} from '~/utils/officeLocation'

const ACCRA = { lat: 5.56, lng: -0.1969 }

describe('parseCoordinate', () => {
  it('reads numbers as typed and as MySQL returns DECIMAL columns', () => {
    expect(parseCoordinate('5.5600')).toBe(5.56)
    expect(parseCoordinate(' -0.1969 ')).toBe(-0.1969)
    expect(parseCoordinate('-0.19690000')).toBe(-0.1969)
    expect(parseCoordinate('+1.2')).toBe(1.2)
    expect(parseCoordinate('.5')).toBe(0.5)
    expect(parseCoordinate(7.08)).toBe(7.08)
  })

  it('keeps 0, which is a real coordinate', () => {
    expect(parseCoordinate('0')).toBe(0)
    expect(parseCoordinate('0.00000000')).toBe(0)
    expect(parseCoordinate(0)).toBe(0)
  })

  it('is null for nothing, half-typed or non-numeric input', () => {
    for (const value of [null, undefined, '', '   ', '-', '.', 'abc', '5,56', '1e3', NaN, {}]) {
      expect(parseCoordinate(value)).toBeNull()
    }
  })
})

describe('coordinateProblem', () => {
  it('accepts an empty field and numbers in range', () => {
    expect(coordinateProblem('', 'latitude')).toBeNull()
    expect(coordinateProblem(null, 'longitude')).toBeNull()
    expect(coordinateProblem('90', 'latitude')).toBeNull()
    expect(coordinateProblem('-180', 'longitude')).toBeNull()
  })

  it('explains what is wrong', () => {
    expect(coordinateProblem('abc', 'latitude')).toBe('Enter a number, e.g. 5.5600')
    expect(coordinateProblem('-', 'longitude')).toMatch(/negative/)
    expect(coordinateProblem('91', 'latitude')).toBe('Enter a number between -90 and 90')
    expect(coordinateProblem('-181', 'longitude')).toBe('Enter a number between -180 and 180')
  })
})

describe('toCoordinates', () => {
  it('is the point when both numbers are there', () => {
    expect(toCoordinates('5.56000000', '-0.19690000')).toEqual(ACCRA)
    // Tema, on the prime meridian.
    expect(toCoordinates(5.6698, 0)).toEqual({ lat: 5.6698, lng: 0 })
  })

  it('is null when either is missing or out of range', () => {
    expect(toCoordinates(null, null)).toBeNull()
    expect(toCoordinates('5.56', '')).toBeNull()
    expect(toCoordinates('', '-0.1969')).toBeNull()
    expect(toCoordinates('95', '-0.1969')).toBeNull()
    expect(toCoordinates('5.56', '190')).toBeNull()
  })

  it('treats 0, 0 as no location — what an emptied number field used to send', () => {
    expect(toCoordinates(0, 0)).toBeNull()
    expect(toCoordinates('0.00000000', '0.00000000')).toBeNull()
  })
})

describe('splitCoordinatePair', () => {
  it('splits what Google Maps copies', () => {
    expect(splitCoordinatePair('5.560014, -0.205744')).toEqual(['5.560014', '-0.205744'])
    expect(splitCoordinatePair(' 6.6885,-1.6244 ')).toEqual(['6.6885', '-1.6244'])
  })

  it('leaves anything else alone', () => {
    for (const value of ['5.56', '5.56,', ', -0.2', '5.56, -0.2, 3', 'Accra, Ghana', 5.56, null]) {
      expect(splitCoordinatePair(value)).toBeNull()
    }
  })
})

describe('formatCoordinate', () => {
  it('drops trailing zeros and stops at six decimals', () => {
    expect(formatCoordinate(5.56)).toBe('5.56')
    expect(formatCoordinate(-0.1969)).toBe('-0.1969')
    expect(formatCoordinate(10)).toBe('10')
    expect(formatCoordinate(5.123456789)).toBe('5.123457')
  })

  it('never writes an exponent or a negative zero', () => {
    expect(formatCoordinate(0.0000001)).toBe('0')
    expect(formatCoordinate(-0.0000001)).toBe('0')
  })
})

describe('isInGhana', () => {
  it('is true across the country', () => {
    expect(isInGhana(ACCRA)).toBe(true)
    expect(isInGhana({ lat: 9.4008, lng: -0.8393 })).toBe(true) // Tamale
    expect(isInGhana({ lat: 6.1, lng: 1.19 })).toBe(true) // Aflao
    expect(isInGhana({ lat: 4.75, lng: -2.1 })).toBe(true) // Cape Three Points
  })

  it('catches swapped numbers and a lost minus sign', () => {
    expect(isInGhana({ lat: -0.1969, lng: 5.56 })).toBe(false)
    expect(isInGhana({ lat: 6.6885, lng: 1.6244 })).toBe(false) // Kumasi without its minus
  })
})

describe('mapLinkUrl', () => {
  it('opens the point in Google Maps', () => {
    expect(mapLinkUrl(ACCRA)).toBe('https://www.google.com/maps/search/?api=1&query=5.56%2C-0.1969')
  })
})

describe('map tiles', () => {
  it('puts the point where Web Mercator does', () => {
    expect(worldPixel({ lat: 0, lng: 0 }, 0)).toEqual({ x: 128, y: 128 })
    const { x, y } = worldPixel(ACCRA, 16)
    expect(Math.floor(x / MAP_TILE_SIZE)).toBe(32732)
    expect(Math.floor(y / MAP_TILE_SIZE)).toBe(31754)
  })

  it('covers the area around the point with the point at the centre', () => {
    const tiles = tilesAround(ACCRA, 16, 300, 100)
    expect(tiles.length).toBeGreaterThanOrEqual(3)
    for (const tile of tiles) {
      expect(tile.url).toMatch(/^https:\/\/tile\.openstreetmap\.org\/16\/\d+\/\d+\.png$/)
    }
    // Together the tiles reach past every edge of the area.
    expect(Math.min(...tiles.map((t) => t.left))).toBeLessThanOrEqual(-300)
    expect(Math.max(...tiles.map((t) => t.left + MAP_TILE_SIZE))).toBeGreaterThanOrEqual(300)
    expect(Math.min(...tiles.map((t) => t.top))).toBeLessThanOrEqual(-100)
    expect(Math.max(...tiles.map((t) => t.top + MAP_TILE_SIZE))).toBeGreaterThanOrEqual(100)
    // The point's own tile contains it.
    const own = tiles.find((t) => t.url.endsWith('/16/32732/31754.png'))
    expect(own).toBeDefined()
    expect(own!.left).toBeLessThanOrEqual(0)
    expect(own!.left + MAP_TILE_SIZE).toBeGreaterThan(0)
  })

  it('wraps round east-west and stops at the poles', () => {
    const tiles = tilesAround({ lat: 85, lng: 179.99 }, 1, 300, 300)
    expect(tiles.every((t) => /\/1\/[01]\/[01]\.png$/.test(t.url))).toBe(true)
    expect(new Set(tiles.map((t) => t.key)).size).toBe(tiles.length)
  })
})
