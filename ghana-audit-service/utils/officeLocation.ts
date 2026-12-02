/**
 * Where an office is on the map: the latitude and longitude entered at
 * /admin/offices.
 *
 * On /contact every office that has both numbers gets a "View on map" link
 * (Google Maps, in a new tab); the head office's location is also shown on an
 * embedded OpenStreetMap map, and every other office's on one that loads when
 * the visitor asks for it ("Show map"). The admin form previews the point on
 * the same embedded map so the editor can see the pin is in the right place.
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

// ── Embedded OpenStreetMap ────────────────────────────────────────────────
//
// OpenStreetMap's own embeddable map (export/embed.html): pan, zoom, a marker
// on the point and OSM's attribution, in an <iframe>. The CSP's frame-src
// allows OSM_EMBED_ORIGIN for it (nuxt.config.ts).

export const OSM_EMBED_ORIGIN = 'https://www.openstreetmap.org'

/**
 * Half the width and height of the area an embedded map opens on, in degrees:
 * about 1.3 km by 0.9 km around the point, a few streets either side.
 */
export const EMBED_HALF_SPAN = { lng: 0.006, lat: 0.004 } as const

/** The OpenStreetMap embed centred on the point, with a marker on it. */
export function osmEmbedUrl(point: Coordinates): string {
  const bbox = [
    point.lng - EMBED_HALF_SPAN.lng,
    point.lat - EMBED_HALF_SPAN.lat,
    point.lng + EMBED_HALF_SPAN.lng,
    point.lat + EMBED_HALF_SPAN.lat
  ]
  const params = new URLSearchParams({
    bbox: bbox.map(formatCoordinate).join(','),
    layer: 'mapnik',
    marker: `${formatCoordinate(point.lat)},${formatCoordinate(point.lng)}`
  })
  return `${OSM_EMBED_ORIGIN}/export/embed.html?${params}`
}
