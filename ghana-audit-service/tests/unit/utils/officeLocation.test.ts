import { describe, it, expect } from 'vitest'
import {
  OSM_EMBED_ORIGIN,
  coordinateProblem,
  formatCoordinate,
  isInGhana,
  mapLinkUrl,
  parseCoordinate,
  osmEmbedUrl,
  splitCoordinatePair,
  toCoordinates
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

describe('osmEmbedUrl', () => {
  it("centres OpenStreetMap's embed on the point, with a marker on it", () => {
    const url = new URL(osmEmbedUrl(ACCRA))
    expect(`${url.origin}${url.pathname}`).toBe(`${OSM_EMBED_ORIGIN}/export/embed.html`)
    expect(url.searchParams.get('layer')).toBe('mapnik')
    expect(url.searchParams.get('marker')).toBe('5.56,-0.1969')
    expect(url.searchParams.get('bbox')).toBe('-0.2029,5.556,-0.1909,5.564')
    // OSM's own embed code encodes the commas.
    expect(url.search).toContain('marker=5.56%2C-0.1969')
  })

  it('opens on a few streets either side of the point', () => {
    const [west, south, east, north] = new URL(osmEmbedUrl(ACCRA)).searchParams
      .get('bbox')!
      .split(',')
      .map(Number)
    expect(west).toBeLessThan(ACCRA.lng)
    expect(east).toBeGreaterThan(ACCRA.lng)
    expect(south).toBeLessThan(ACCRA.lat)
    expect(north).toBeGreaterThan(ACCRA.lat)
    expect(east - west).toBeCloseTo(0.012)
    expect(north - south).toBeCloseTo(0.008)
  })
})
