/**
 * Where an office is on the map: the latitude and longitude entered at
 * /admin/offices.
 *
 * Visitors get a "View on map" link (Google Maps, in a new tab) for every
 * office on /contact that has both numbers. The admin form previews the point
 * on OpenStreetMap images so the editor can see the pin is in the right
 * place. Neither embeds a third-party frame or script, so the CSP stays as
 * it is: map images are plain `<img>`s (`img-src https:`).
 *
 * Shared by the admin form, the server-side validation and the transforms,
 * so they all agree on what counts as a location.
 */

export interface Coordinates {
  lat: number
  lng: number
}

export type CoordinateAxis = 'latitude' | 'longitude'

export const COORDINATE_LIMITS: Record<CoordinateAxis, number> = {
  latitude: 90,
  longitude: 180
}

/**
 * A generous box around Ghana (the country spans about 4.7°N–11.2°N and
 * 3.3°W–1.2°E). A point outside it is certainly not in Ghana, which usually
 * means the two numbers were swapped or a minus sign was lost.
 */
export const GHANA_BOUNDS = { south: 4.5, north: 11.5, west: -3.5, east: 1.5 } as const

const NUMBER_PATTERN = /^[+-]?(?:\d+\.?\d*|\.\d+)$/

/**
 * A coordinate as typed or stored ("5.5600", 5.56, "-0.1969") as a number;
 * null when there is none or it is not a number.
 */
export function parseCoordinate(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  if (typeof value !== 'string') return null
  const text = value.trim()
  if (!text || !NUMBER_PATTERN.test(text)) return null
  return Number(text)
}

/** Why a typed coordinate can't be saved, or null when it can (empty is fine). */
export function coordinateProblem(value: unknown, axis: CoordinateAxis): string | null {
  if (value === null || value === undefined || String(value).trim() === '') return null
  const limit = COORDINATE_LIMITS[axis]
  const number = parseCoordinate(value)
  if (number === null) {
    return axis === 'latitude'
      ? 'Enter a number, e.g. 5.5600'
      : 'Enter a number, e.g. -0.1969 (west of Greenwich is negative)'
  }
  if (Math.abs(number) > limit) return `Enter a number between -${limit} and ${limit}`
  return null
}

/**
 * Both coordinates as a point, or null when either is missing, not a number
 * or out of range. 0, 0 (in the sea off West Africa) is what an empty number
 * field used to be saved as, so it counts as no location.
 */
export function toCoordinates(lat: unknown, lng: unknown): Coordinates | null {
  const latitude = parseCoordinate(lat)
  const longitude = parseCoordinate(lng)
  if (latitude === null || longitude === null) return null
  if (Math.abs(latitude) > COORDINATE_LIMITS.latitude) return null
  if (Math.abs(longitude) > COORDINATE_LIMITS.longitude) return null
  if (latitude === 0 && longitude === 0) return null
  return { lat: latitude, lng: longitude }
}

/**
 * "5.560014, -0.205744" — what Google Maps copies when you click the numbers
 * at the top of its right-click menu — as the two numbers, latitude first.
 * Null for anything else.
 */
export function splitCoordinatePair(value: unknown): [string, string] | null {
  if (typeof value !== 'string') return null
  const parts = value.split(',').map((part) => part.trim())
  if (parts.length !== 2 || !parts.every((part) => NUMBER_PATTERN.test(part))) return null
  return [parts[0], parts[1]]
}

/** A coordinate with at most six decimals (about 10 cm) and no trailing zeros. */
export function formatCoordinate(value: number): string {
  const text = value.toFixed(6).replace(/\.?0+$/, '')
  return text === '-0' ? '0' : text
}

/** Whether the point lies in the box around Ghana (GHANA_BOUNDS). */
export function isInGhana(point: Coordinates): boolean {
  return (
    point.lat >= GHANA_BOUNDS.south &&
    point.lat <= GHANA_BOUNDS.north &&
    point.lng >= GHANA_BOUNDS.west &&
    point.lng <= GHANA_BOUNDS.east
  )
}

/**
 * The point in Google Maps — what most visitors use for directions, and on a
 * phone it opens the Maps app.
 */
export function mapLinkUrl(point: Coordinates): string {
  const query = `${formatCoordinate(point.lat)},${formatCoordinate(point.lng)}`
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`
}

// ── Map images for the admin preview ──────────────────────────────────────
//
// OpenStreetMap serves the world as 256 × 256 images ("tiles") in the Web
// Mercator projection; at zoom z it is 2^z tiles across and down. The preview
// lays out the few tiles around the point with the point at its centre.

export const MAP_TILE_SIZE = 256
export const MAP_ZOOM = { min: 5, max: 18, default: 16 } as const
export const OSM_COPYRIGHT_URL = 'https://www.openstreetmap.org/copyright'

/** Web Mercator stops at about ±85.05° latitude. */
const MAX_MERCATOR_LATITUDE = 85.05112878

/** The point's position in pixels on the whole-world map at `zoom`. */
export function worldPixel(point: Coordinates, zoom: number): { x: number; y: number } {
  const size = MAP_TILE_SIZE * 2 ** zoom
  const lat = Math.max(-MAX_MERCATOR_LATITUDE, Math.min(MAX_MERCATOR_LATITUDE, point.lat))
  const sin = Math.sin((lat * Math.PI) / 180)
  return {
    x: ((point.lng + 180) / 360) * size,
    y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * size
  }
}

export interface MapTile {
  key: string
  url: string
  /** Offset of the tile's top-left corner from the point, in pixels. */
  left: number
  top: number
}

/**
 * The tiles that cover `halfWidth` pixels either side of the point and
 * `halfHeight` above and below it, at `zoom`.
 */
export function tilesAround(
  point: Coordinates,
  zoom: number,
  halfWidth: number,
  halfHeight: number
): MapTile[] {
  const { x, y } = worldPixel(point, zoom)
  const px = Math.round(x)
  const py = Math.round(y)
  const count = 2 ** zoom
  const tiles: MapTile[] = []
  const firstRow = Math.floor((py - halfHeight) / MAP_TILE_SIZE)
  const lastRow = Math.floor((py + halfHeight) / MAP_TILE_SIZE)
  const firstColumn = Math.floor((px - halfWidth) / MAP_TILE_SIZE)
  const lastColumn = Math.floor((px + halfWidth) / MAP_TILE_SIZE)
  for (let row = firstRow; row <= lastRow; row++) {
    if (row < 0 || row >= count) continue
    for (let column = firstColumn; column <= lastColumn; column++) {
      // The map repeats east-west, so a column past either edge wraps round.
      const wrapped = ((column % count) + count) % count
      tiles.push({
        key: `${zoom}/${column}/${row}`,
        url: `https://tile.openstreetmap.org/${zoom}/${wrapped}/${row}.png`,
        left: column * MAP_TILE_SIZE - px,
        top: row * MAP_TILE_SIZE - py
      })
    }
  }
  return tiles
}
