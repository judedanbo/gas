/**
 * Static asset detection. Used by the rate-limit middleware (so a single
 * page load doesn't burn through a user's quota) and the analytics
 * middleware (so request_events stays focused on real navigation/API
 * activity instead of every CSS/JS chunk).
 */

const STATIC_PATH_PREFIXES = [
  '/_nuxt/',
  '/_ipx/',
  '/__nuxt/',
  '/__nuxt_island/',
  '/_loading/',
  '/_payload.json',
  '/icons/'
]

const STATIC_EXACT_PATHS = new Set([
  '/favicon.ico',
  '/favicon.svg',
  '/robots.txt',
  '/sitemap.xml',
  '/manifest.webmanifest',
  '/sw.js',
  '/registerSW.js'
])

const STATIC_FILE_EXTENSIONS =
  /\.(?:css|js|mjs|map|png|jpe?g|gif|svg|webp|avif|ico|woff2?|ttf|otf|eot|json|txt|xml)$/i

export function isStaticAsset(path: string): boolean {
  if (STATIC_EXACT_PATHS.has(path)) return true
  if (path.startsWith('/workbox-')) return true
  for (const prefix of STATIC_PATH_PREFIXES) {
    if (path.startsWith(prefix)) return true
  }
  return STATIC_FILE_EXTENSIONS.test(path)
}

/**
 * Folders under `public/uploads/` that hold downloads, not static assets.
 * Their PDFs must be fetched through /api/downloads/** so they are subject to
 * per-IP download limits and bandwidth accounting.
 *
 * Shared with the build: modules/download-only-assets.ts keeps everything in
 * these folders out of Nitro's static asset manifest. Nitro's static handler
 * runs ahead of all server middleware, so a file it knows about is served
 * before the block below is ever reached.
 */
export const DOWNLOAD_ONLY_UPLOAD_DIRS = ['reports', 'publications'] as const

/**
 * Direct requests for the PDFs in those folders. The rate-limit middleware
 * blocks them with 403; the analytics middleware skips them so we don't log
 * blocked-but-noisy attempts twice.
 */
export const BLOCKED_DIRECT_PATHS = new RegExp(
  `^/uploads/(?:${DOWNLOAD_ONLY_UPLOAD_DIRS.join('|')})/.+\\.pdf$`,
  'i'
)
