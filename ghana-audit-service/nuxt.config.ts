// https://nuxt.com/docs/api/configuration/nuxt-config
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { pageCacheRule } from './server/utils/pageCache'
import { CATALOG_CODES, DEFAULT_LANGUAGE, LANGUAGE_CATALOG } from './utils/languageCatalog'

const __dirname = dirname(fileURLToPath(import.meta.url))
const isDev = process.env.NODE_ENV !== 'production'

// Route rule for a cached public page (see "Page caching" in routeRules). Off in
// dev, like the public API caches, so SSR changes show up on reload.
const cachedPage = (ttlSeconds: number) => (isDev ? {} : pageCacheRule(ttlSeconds))

// English plus every language the site can be switched to (see
// utils/languageCatalog.ts). All of them get routes at build time; which ones
// visitors can actually reach is decided at runtime from the admin panel
// (/admin/languages, enforced by server/middleware/01-locale-gate.ts).
const i18nLocales = [DEFAULT_LANGUAGE, ...LANGUAGE_CATALOG].map((language) => ({
  code: language.code,
  name: language.nativeName,
  language: language.language,
  dir: language.dir,
  // English is the source text. Every other language loads its bundled file
  // (if it ships one) and then the translations entered in the admin panel,
  // which win — see i18n/locales/overrides.ts.
  files:
    language.code === DEFAULT_LANGUAGE.code
      ? [language.file as string]
      : [...(language.file ? [language.file] : []), 'overrides.ts']
}))

// Page-cache TTLs (seconds) for DB-backed public pages, by English path. See
// "Page caching" in routeRules for what the rule does.
const CACHED_PAGE_TTLS: Record<string, number> = {
  '/': 600,
  '/reports': 600,
  '/reports/**': 600,
  '/publications': 600,
  '/publications/**': 3600,
  '/media': 600,
  '/media/**': 600,
  '/careers': 600,
  '/careers/**': 600,
  '/contact': 3600,
  // DB-backed site statistics (useSiteStats) — render at runtime so admin
  // edits appear; these are not in prerender.routes. /about shows the home
  // page figures under "Who We Are" and names the years of service in its text.
  '/about': 3600,
  '/about/the-service': 3600,
  '/about/auditor-general': 3600,
  '/about/past-auditors-general': 3600,
  // The departments managed at /admin/departments (useDepartments). On the
  // shorter TTL so an edit made there shows on the page within minutes.
  '/about/departmental-profile': 600,
  '/about/management-team': 3600,
  '/about/management-team/**': 3600,
  '/about/board-members': 3600,
  '/about/board-members/**': 3600,

  // Payload routes for the exact-match cached pages above. A cached page
  // doesn't inline its data: the HTML points at <page>/_payload.json, which
  // is rendered (and cached) like a page and must carry the same rule —
  // Nuxt only extracts payloads on routes with a `cache`/`isr` rule. Nuxt
  // should generate these automatically, but in the production build the
  // generated rules land after routeRules is snapshotted into runtime
  // config (Nuxt 3.21.8, still so in 3.21.10), so /_payload.json 404s and
  // the client hydrates without SSR data. Keep each TTL in sync with its
  // page rule. Pages with a same-TTL `/**` sibling (reports, media,
  // careers, …) are already covered by the wildcard and need no entry here.
  '/_payload.json': 600,
  '/publications/_payload.json': 600, // page is 600; /publications/** would give 3600
  '/contact/_payload.json': 3600,
  '/about/_payload.json': 3600,
  '/about/the-service/_payload.json': 3600,
  '/about/auditor-general/_payload.json': 3600,
  '/about/past-auditors-general/_payload.json': 3600,
  '/about/departmental-profile/_payload.json': 600
}

const cachedPageRules = {
  ...Object.fromEntries(
    Object.entries(CACHED_PAGE_TTLS).map(([path, ttl]) => [path, cachedPage(ttl)])
  ),
  // The PFM Strategy page was replaced by the 2026-2030 Strategic Plan.
  '/publications/pfm-strategy': {
    redirect: { to: '/publications/strategic-plan', statusCode: 301 }
  }
}

/**
 * Repeat a set of English-path route rules under every catalogue language
 * prefix (`/reports` → `/ak/reports`, `/` → `/ak`), so each language gets the
 * same caching and redirects as English.
 */
function localizedRules<T extends { redirect?: { to: string; statusCode: number } }>(
  rules: Record<string, T>
): Record<string, T> {
  const out: Record<string, T> = { ...rules }
  for (const code of CATALOG_CODES) {
    for (const [path, rule] of Object.entries(rules)) {
      out[path === '/' ? `/${code}` : `/${code}${path}`] = rule.redirect
        ? { ...rule, redirect: { ...rule.redirect, to: `/${code}${rule.redirect.to}` } }
        : rule
    }
  }
  return out
}

export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  // DevTools only in dev — it ships debugging surface area otherwise.
  devtools: { enabled: isDev },

  // Don't emit source maps to the browser in production (would expose readable
  // source). Server maps are also disabled to keep source out of the image;
  // set `server: true` if you want line-accurate server stack traces in logs.
  sourcemap: { client: false, server: false },

  // Enable TypeScript
  typescript: {
    strict: true,
    // Run `npm run typecheck` separately — keeping vue-tsc out of `nuxt build`
    // avoids a 5-10 min penalty on every deploy (especially on WSL2).
    typeCheck: false
  },

  // Global CSS
  css: ['~/assets/css/variables.css', '~/assets/css/tailwind.css'],

  // Modules
  modules: [
    '@vueuse/nuxt',
    '@nuxtjs/google-fonts',
    '@nuxtjs/tailwindcss',
    '@nuxtjs/i18n',
    '@nuxt/icon',
    '@nuxt/image',
    '@nuxtjs/color-mode',
    '@nuxtjs/sitemap',
    '@vite-pwa/nuxt',
    'nuxt-security'
  ],

  // PWA configuration
  pwa: {
    registerType: 'autoUpdate',
    manifest: {
      name: 'Ghana Audit Service',
      short_name: 'GAS',
      description: 'Official website of the Ghana Audit Service - Protecting the Public Purse',
      theme_color: '#006B3F',
      background_color: '#ffffff',
      display: 'standalone',
      orientation: 'portrait',
      scope: '/',
      start_url: '/',
      icons: [
        {
          src: '/pwa-icons/icon-192x192.svg',
          sizes: '192x192',
          type: 'image/svg+xml'
        },
        {
          src: '/pwa-icons/icon-512x512.svg',
          sizes: '512x512',
          type: 'image/svg+xml'
        },
        {
          src: '/pwa-icons/icon-512x512.svg',
          sizes: '512x512',
          type: 'image/svg+xml',
          purpose: 'any maskable'
        }
      ]
    },
    workbox: {
      // No navigateFallback: pages are server-rendered, so '/' is never in the precache
      // manifest and createHandlerBoundToURL('/') throws non-precached-url at
      // service-worker evaluation, aborting the rest of sw.js. Navigations must
      // go to the network on this site; only static assets are precached.
      navigateFallback: null,
      globPatterns: ['**/*.{js,css,html,png,svg,ico,woff,woff2}'],
      // pdf.js (the report reader's engine, served by modules/pdfjs-assets.ts)
      // is ~2 MB that only visitors who read a report online need; the browser
      // caches it for a year. Keep it out of the precache every visitor pays for.
      globIgnores: ['pdfjs/**'],
      // Some report cover images exceed workbox's 2 MiB default and would
      // abort the service-worker build; raise the precache size ceiling.
      maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
      runtimeCaching: [
        {
          urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
          handler: 'CacheFirst',
          options: {
            cacheName: 'google-fonts-cache',
            expiration: {
              maxEntries: 10,
              maxAgeSeconds: 60 * 60 * 24 * 365 // 1 year
            },
            cacheableResponse: {
              statuses: [0, 200]
            }
          }
        },
        {
          urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
          handler: 'CacheFirst',
          options: {
            cacheName: 'gstatic-fonts-cache',
            expiration: {
              maxEntries: 10,
              maxAgeSeconds: 60 * 60 * 24 * 365 // 1 year
            },
            cacheableResponse: {
              statuses: [0, 200]
            }
          }
        }
      ]
    },
    client: {
      installPrompt: true
    },
    devOptions: {
      enabled: false,
      type: 'module'
    }
  },

  // Sitemap configuration
  site: {
    url: 'https://audit.gov.gh'
  },

  sitemap: {
    // App pages (/citizenseye, /tracker, …) live in the database.
    sources: ['/api/__sitemap__/apps']
  },

  // Color mode (dark mode) configuration
  colorMode: {
    classSuffix: '',
    preference: 'system',
    fallback: 'light',
    storageKey: 'gas-color-mode'
  },

  // Image optimization
  image: {
    quality: 80,
    format: ['webp', 'jpg', 'png'],
    screens: {
      xs: 320,
      sm: 640,
      md: 768,
      lg: 1024,
      xl: 1280,
      '2xl': 1536
    }
  },

  // Icon configuration
  icon: {
    size: '24px',
    class: 'icon',
    // Resolve icons through the same-origin server endpoint (/api/_nuxt_icon),
    // backed by the local server bundle below. This is the universal resolver
    // for dynamic / DB-sourced icon names (e.g. organization.icon) that the
    // client-bundle scanner cannot see as static literals.
    provider: 'server',
    serverBundle: 'local',
    // Ship icons in the client JS so client-rendered pages (e.g. ssr:false
    // /admin/**) never reach for the Iconify CDN, which CSP `connect-src 'self'`
    // blocks. scan picks up literal `prefix:name` strings; .ts/.js are added to
    // the default globs because utils/iconMap.ts holds icon aliases as plain TS.
    clientBundle: {
      scan: {
        globInclude: ['**/*.{vue,jsx,tsx,ts,js,md,mdc,mdx}']
      },
      // Safety net for any name the scanner cannot see as a plain literal.
      icons: [],
      sizeLimitKb: 512 // headroom above the 256 default; current usage is far less
    },
    // Never fall back to the remote Iconify API — a missing icon should render
    // nothing rather than violate CSP. All collections are bundled locally.
    fallbackToApi: false
  },

  // Override the icon server-bundle alias so prerendering resolves icons via
  // process.cwd() instead of the virtual import.meta.url that Nitro injects.
  hooks: {
    'nitro:config'(nitroConfig) {
      nitroConfig.alias = nitroConfig.alias || {}
      nitroConfig.alias['#nuxt-icon-server-bundle'] = resolve(__dirname, 'server/utils/icon-bundle')
    }
  },

  // i18n Configuration
  i18n: {
    locales: i18nLocales,
    defaultLocale: 'en',
    vueI18n: 'i18n.config.ts',
    bundle: {
      fullInstall: false
    },
    langDir: 'locales',
    strategy: 'prefix_except_default',
    // Locale comes from the URL prefix only. Cookie/Accept-Language detection is
    // deliberately off: most public pages are cached (see routeRules) and one
    // render is replayed to every visitor, so the detection result of whoever
    // triggered it (its Set-Cookie and root redirect) would be served to all of
    // them — English visitors received `gas_locale=ak` and were bounced off /ak.
    // (server/plugins/pageCache.ts also refuses to cache a render that sets a
    // cookie, but a redirect would still be shared.)
    detectBrowserLanguage: false,
    // SEO - hreflang tags
    baseUrl: 'https://audit.gov.gh'
  },

  // TailwindCSS Configuration
  tailwindcss: {
    cssPath: '~/assets/css/tailwind.css',
    configPath: 'tailwind.config.ts',
    exposeConfig: false,
    viewer: process.env.NODE_ENV !== 'production'
  },

  // Google Fonts - Modern government typography
  // Using variable fonts to reduce HTTP requests and file size
  googleFonts: {
    families: {
      'Open+Sans': {
        wght: '400..700' // Variable font weight range
      },
      'Plus+Jakarta+Sans': {
        wght: '500..800' // Variable font for headings (medium to extrabold)
      }
    },
    display: 'swap',
    prefetch: true,
    preconnect: true,
    subsets: ['latin', 'latin-ext']
  },

  // App configuration
  app: {
    head: {
      // Note: lang attribute is managed by @nuxtjs/i18n based on current locale
      title: 'Ghana Audit Service',
      titleTemplate: '%s | Ghana Audit Service',
      meta: [
        { charset: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
        {
          name: 'description',
          content:
            'The Ghana Audit Service - Constitutional mandate to audit public accounts and protect the public purse of Ghana.'
        },
        { name: 'format-detection', content: 'telephone=no' },
        { name: 'theme-color', content: '#006B3F' },
        // Open Graph
        { property: 'og:type', content: 'website' },
        { property: 'og:site_name', content: 'Ghana Audit Service' },
        // Twitter
        { name: 'twitter:card', content: 'summary_large_image' }
      ],
      link: [
        { rel: 'icon', type: 'image/x-icon', href: '/favicon.ico' },
        { rel: 'apple-touch-icon', sizes: '180x180', href: '/apple-touch-icon.png' }
      ]
    }
  },

  // Runtime config
  runtimeConfig: {
    // Private keys (server-side only)
    apiSecret: '',
    smtpHost: '',
    smtpPort: '587',
    smtpUser: '',
    smtpPass: '',
    // No default sender: an unconfigured From has no safe value (providers like
    // M365 reject a From the auth mailbox can't send as). Set NUXT_SMTP_FROM to
    // an authorized address; until then email is skipped (see server/utils/email.ts).
    smtpFrom: '',
    // HR application API — supplies staff-related site statistics. Left empty
    // by default; when unset the HR integration is a graceful no-op and figures
    // fall back to their manual values. Filled from NUXT_HR_API_BASE_URL /
    // NUXT_HR_API_KEY. Keep server-side only (never expose the key to clients).
    hrApiBaseUrl: '',
    hrApiKey: '',
    // Public keys (exposed to client)
    public: {
      siteUrl: 'https://audit.gov.gh',
      siteName: 'Ghana Audit Service',
      contactEmail: 'info@audit.gov.gh',
      contactPhone: '+233 (302) 664929',
      // Social profiles — links are hidden until a URL is configured
      // (NUXT_PUBLIC_SOCIAL_FACEBOOK_URL etc.)
      socialFacebookUrl: '',
      socialTwitterUrl: '',
      socialLinkedinUrl: '',
      socialYoutubeUrl: ''
    }
  },

  // Nitro server configuration
  nitro: {
    // Keep report PDFs (136MB+) out of .output/public. They are never served
    // from the build output: production excludes public/pdf via .dockerignore
    // (downloads stream from Azure Blob / the API), and local dev resolves
    // them from cwd public/ (resolvePublicAsset). Without this, every build
    // spent minutes brotli-compressing them at max quality only for the
    // compressed copies to be deleted again.
    //
    // The publication PDFs in public/uploads/publications are ignored too,
    // by modules/download-only-assets.ts, which adds them back to the build
    // output once the server is built: unlike public/pdf they still have to
    // ship in the image, but must not be in Nitro's static asset manifest.
    //
    // The pattern must be ABSOLUTE: Nitro resolves relative ignore patterns
    // against its srcDir (which Nuxt sets to server/), then silently drops
    // any pattern that escapes the public dir — a relative 'public/pdf/**'
    // becomes '../server/public/pdf/**' and is discarded without effect.
    ignore: [resolve(__dirname, 'public/pdf') + '/**'],
    // Also gzip/brotli-compresses every PDF in public/, for nothing; see
    // modules/download-only-assets.ts for how those copies are dropped.
    compressPublicAssets: true,
    // Route-rule caches (public pages and APIs, see routeRules) live in process
    // memory, keyed by full URL including the query string. Unbounded, every
    // crawled page and every unique `?query` would stay resident until the pod
    // hits its 512Mi limit (the app alone sits around 300–400 MB RSS, and a
    // cached page is 150–300 KB, mostly inlined CSS). This evicts the least
    // recently used entries past 32 MB — roughly 150 pages, well above the hot
    // set. Raise it with the pod's memory limit. Production only: dev and
    // prerender keep Nitro's fs cache.
    storage: {
      cache: { driver: 'lru-cache', max: 1000, maxSize: 32 * 1024 * 1024 }
    },
    experimental: {
      // Enable Nitro tasks (server/tasks/**) so the analytics rollup +
      // retention jobs can run on the schedule below.
      tasks: true
    },
    scheduledTasks: {
      // Roll up the previous hour into route_stats_hourly at :05 every hour.
      '5 * * * *': ['analytics:rollup-hourly'],
      // Refresh bot_signatures every 5 minutes from the last 24h of events.
      '*/5 * * * *': ['analytics:detect-bots'],
      // Trim raw request_events past ANALYTICS_RETENTION_DAYS once a day.
      '0 3 * * *': ['analytics:retention-raw'],
      // Trim abuse_incidents per severity tier (info=90d, warn/critical=365d).
      '15 3 * * *': ['analytics:retention-incidents'],
      // Decay scores on bot_signatures not seen in a week.
      '30 3 * * *': ['analytics:bot-decay'],
      // Email new critical abuse incidents (admin lockouts, SQL-injection /
      // path-traversal payloads). No-op until ANALYTICS_ALERT_EMAILS and SMTP
      // are set; every pod runs it, one sends (see utils/analytics/abuseAlerts.ts).
      '*/15 * * * *': ['analytics:abuse-alerts'],
      // Refresh HR-backed site statistics from the HR API daily at 04:00.
      // No-op until NUXT_HR_API_BASE_URL / NUXT_HR_API_KEY are configured.
      '0 4 * * *': ['hr:refresh-stats']
    },
    prerender: {
      // Only fully static pages are prerendered at build time. DB-backed pages
      // render at runtime instead (cached, see routeRules) so `nuxt build`
      // needs no MySQL and the crawler can't wander into data routes (e.g.
      // /publications/[slug]) and fail. crawlLinks is off to keep prerendering
      // to this explicit list.
      //
      // The site chrome on these pages is still live data: the languages on
      // offer and the footer's contact details (the head office) are whatever
      // the build could read, so both are refreshed in the browser after
      // hydration — plugins/site-languages.ts, plugins/site-contact.client.ts.
      crawlLinks: false,
      routes: [
        // None of the About pages is prerendered. '/about', '/about/the-service',
        // '/about/past-auditors-general' and '/about/departmental-profile' show
        // DB-backed site statistics (useSiteStats; /about also names the years
        // of service in its text), and the departmental profile lists the
        // departments managed at /admin/departments. The build has no database,
        // so a prerendered copy would freeze the built-in figures into the page
        // (and log the failed /api/site-stats query); they render at runtime
        // and are page-cached instead — see CACHED_PAGE_TTLS at the top.
        // tests/unit/utils/siteStats.test.ts keeps every page with a stat
        // display out of this list.
        '/privacy-policy',
        '/terms',
        '/accessibility',
        '/search'
      ],
      // '/_i18n' — the i18n module's locale message routes. Prerendered pages
      // would otherwise pull them into the build as static files, which shadow
      // the live route and freeze every language's messages at build time;
      // they must stay dynamic so translations entered in the admin panel
      // (i18n/locales/overrides.ts) are served.
      ignore: ['/admin', '/admin/**', '/_ipx/**', '/api/downloads/**', '/_i18n']
    },
    // Route rules
    routeRules: {
      // ── Page caching ──────────────────────────────────────────────────
      // DB-backed content pages render on demand at runtime (where MySQL
      // exists, so `nuxt build` needs no database) and are then served from an
      // in-process cache, stale-while-revalidate: each pod renders a given URL
      // at most once per TTL, after which the next request gets the stale copy
      // while a background render refreshes it — admin edits show up within
      // about one TTL. TTLs are seconds; tune to how often each page changes.
      //
      // cachedPage() emits a Nitro `cache` rule. Don't use `isr` here: only the
      // Vercel/Netlify presets cache on it, so on our node-server build it
      // rendered every request (full SSR + MySQL queries per page view).
      //
      // A cached render sees no request headers or cookies, and its response
      // is replayed to every visitor, so server/plugins/pageCache.ts gives each
      // response a fresh CSP nonce, keeps it out of shared caches, and won't
      // store a render that set a cookie or hit a failed data fetch
      // (plugins/page-cache.server.ts). See server/utils/pageCache.ts.
      // The rules themselves are in `cachedPageRules` at the top of this file,
      // generated for English and for every catalogue language prefix.
      ...localizedRules(cachedPageRules),

      // Exclude image optimization and download routes from prerendering —
      // the crawler discovers every srcset breakpoint, adding 90+ routes at
      // ~1s each. Images are generated on-demand at runtime instead.
      '/_ipx/**': { prerender: false },
      '/api/downloads/**': { prerender: false },

      // PWA service worker - prevent Vue Router warning in dev
      '/sw.js': { prerender: false },
      '/workbox-*.js': { prerender: false },

      // Kubernetes probes (server/routes/healthz.ts, readyz.ts) must always
      // reflect live state; a cached answer would mask a wedged pod.
      '/healthz': { cache: false },
      '/readyz': { cache: false },

      // Public API caching - disabled in dev, SWR in production.
      // /api/reports (list) is wrapped with defineAnalyticsCachedHandler
      // so its cache hits land in request_events.cache_hit; the route-rule
      // cache must be off for that one path, otherwise the outer rule
      // serves cached without giving the wrapper a chance to flag the hit.
      // /api/reports/** (detail + deeper) still uses route-rule caching
      // until those handlers are migrated too.
      '/api/reports': { cache: false },
      '/api/reports/**': { cache: isDev ? false : { maxAge: 300, staleMaxAge: 600 } },
      '/api/news/**': { cache: isDev ? false : { maxAge: 300, staleMaxAge: 600 } },
      '/api/publications/**': { cache: isDev ? false : { maxAge: 300, staleMaxAge: 600 } },
      '/api/events/**': { cache: isDev ? false : { maxAge: 300, staleMaxAge: 600 } },
      '/api/slideshow': { cache: isDev ? false : { maxAge: 300, staleMaxAge: 600 } },
      // Live-broadcast status must feel current — keep this TTL short (the
      // handler has its own 60s in-process cache on top; see
      // server/utils/liveEvents.ts for the quota math).
      '/api/live-events': { cache: isDev ? false : { maxAge: 60, staleMaxAge: 120 } },
      '/api/team/**': { cache: isDev ? false : { maxAge: 3600, staleMaxAge: 7200 } },
      '/api/gallery/**': { cache: isDev ? false : { maxAge: 600, staleMaxAge: 1200 } },
      '/api/offices/**': { cache: isDev ? false : { maxAge: 3600, staleMaxAge: 7200 } },
      '/api/management-team/**': { cache: isDev ? false : { maxAge: 3600, staleMaxAge: 7200 } },
      '/api/board-members': { cache: isDev ? false : { maxAge: 3600, staleMaxAge: 7200 } },
      '/api/board-members/**': { cache: isDev ? false : { maxAge: 3600, staleMaxAge: 7200 } },
      // The pop-up lookup runs on every public page load (client-side, since
      // cached pages can't carry it), so share one query per pod per 30s.
      // No stale window: schedules and admin edits take effect within ~30s.
      '/api/announcement': { cache: isDev ? false : { maxAge: 30, swr: false } },
      // The seasonal theme (/admin/seasonal-theme) is read the same way, once per
      // full page load by components/seasonal/Effects.vue: one query per pod per
      // 30 s, and changes and schedule boundaries take effect within ~30 s.
      '/api/seasonal-theme': { cache: isDev ? false : { maxAge: 30, swr: false } },
      // /api/site-stats and /api/auditor-general are intentionally NOT
      // edge-cached: both are tiny indexed SELECTs consumed by cached pages, so
      // full loads are already shielded by the page cache. An edge cache here would
      // only add a staleness layer the admin cannot purge on edit (and
      // /api/auditor-general varies by Accept-Language, which the route-rule
      // cache does not key on), so admin changes surface promptly instead.

      // Admin routes - hidden from SEO, cached only in production. The admin is
      // English-only: modules/admin-routes.ts drops its per-language copies.
      '/admin/**': {
        ssr: false,
        prerender: false,
        headers: { 'X-Robots-Tag': 'noindex, nofollow' },
        cache: isDev ? false : { maxAge: 60, staleMaxAge: 120 }
      },
      '/api/admin/**': {
        cache: false // No caching for admin API (real-time data needed)
      },
      // PDF optimization SSE stream — must not be buffered or compressed.
      '/api/admin/reports/optimize-stream': {
        cache: false,
        headers: { 'Cache-Control': 'no-cache, no-transform', 'X-Accel-Buffering': 'no' }
      },

      // Security headers for all routes
      '/**': {
        headers: {
          'X-Content-Type-Options': 'nosniff',
          'X-Frame-Options': 'SAMEORIGIN',
          'X-XSS-Protection': '1; mode=block',
          'Referrer-Policy': 'strict-origin-when-cross-origin',
          'Permissions-Policy': 'camera=(), microphone=(), geolocation=(self)',
          'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
          'X-DNS-Prefetch-Control': 'off'
          // Content-Security-Policy is managed by nuxt-security (see `security` config
          // below) so it can attach a per-request nonce and drop script-src 'unsafe-inline'
          // / 'unsafe-eval'. A static header here cannot carry a nonce.
        }
      }
    }
  },

  // Security (nuxt-security) — scoped to nonce-based CSP only.
  // All other security headers stay in the routeRules `/**` block above, so the
  // header-management features here are disabled to avoid duplicate/conflicting headers,
  // and the request-handling features are disabled because the app already provides them
  // (rate limiting, CSRF) or they would break legitimate flows (large PDF uploads, admin
  // rich-text). See SECURITY-ASSESSMENT.md finding M-1.
  security: {
    nonce: true,
    removeLoggers: false, // preserve existing console.* logging (e.g. analytics salt warning)
    sri: false,
    rateLimiter: false, // app has its own server/utils/rateLimiter.ts
    requestSizeLimiter: false, // PDF uploads are up to 200MB (validated in fileUpload.ts)
    xssValidator: false, // admin TipTap rich-text would otherwise be rejected
    corsHandler: false, // same-origin app; do not introduce CORS headers
    allowedMethodsRestricter: false,
    headers: {
      contentSecurityPolicy: {
        'default-src': ["'self'"],
        'script-src': ["'self'", "'nonce-{{nonce}}'"], // no 'unsafe-inline' / no 'unsafe-eval'
        'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        'font-src': ["'self'", 'https://fonts.gstatic.com'],
        // data: is required by @nuxt/icon — icons render in CSS mode as data:image/svg+xml URIs.
        // Removing it blocks ~40 icons site-wide (see SECURITY-ASSESSMENT.md L-4). Guarded by
        // tests/e2e/csp.spec.ts. Negligible XSS risk: data: in img-src is not a script vector;
        // script execution is constrained by the nonce-only script-src above.
        // blob: is for the admin upload fields (AdminFileUpload, AdminBulkFileUpload), which
        // preview the picked image from an object URL. Only same-origin script can mint
        // blob: URLs, so this admits no outside content.
        'img-src': ["'self'", 'https:', 'data:', 'blob:'],
        'connect-src': ["'self'"],
        // The PDF reader (components/reports/PdfViewer.vue) parses files in a pdf.js
        // Web Worker served from /pdfjs/<version>/ (modules/pdfjs-assets.ts). Spelled
        // out rather than left to the script-src fallback, so a later script-src
        // change can't silently break the reader.
        'worker-src': ["'self'"],
        // audit.gov.gh: publications whose file still lives on the previous site are
        // framed by the reader (components/reports/PdfReader.vue) on browsers with a
        // desktop PDF viewer.
        // www.openstreetmap.org: office maps on /contact and in the admin office form
        // (OSM_EMBED_ORIGIN in utils/officeLocation.ts, components/ui/LocationMap.vue).
        'frame-src': [
          "'self'",
          'https://www.youtube.com',
          'https://audit.gov.gh',
          'https://www.openstreetmap.org'
        ],
        'base-uri': ["'self'"],
        'object-src': ["'none'"]
      },
      // Headers below are owned by the routeRules `/**` block; disable here to avoid
      // duplicates. COEP/COOP/CORP defaults would also break YouTube embeds + Google Fonts.
      crossOriginEmbedderPolicy: false,
      crossOriginOpenerPolicy: false,
      crossOriginResourcePolicy: false,
      strictTransportSecurity: false,
      xFrameOptions: false,
      xContentTypeOptions: false,
      referrerPolicy: false,
      permissionsPolicy: false,
      xXSSProtection: false,
      xDNSPrefetchControl: false,
      originAgentCluster: false
    }
  },

  // Build optimization
  build: {
    transpile: []
  },

  // Experimental features
  experimental: {
    payloadExtraction: true,
    renderJsonPayloads: true
  },

  // Features configuration
  features: {
    inlineStyles: true
  }
})
