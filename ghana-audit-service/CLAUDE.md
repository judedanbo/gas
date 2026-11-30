# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Ghana Audit Service official website — Nuxt 3 (Vue 3 + TypeScript strict) public site with a built-in authenticated **admin panel**. Data is served from MySQL via Drizzle ORM through Nitro server routes. The site is multilingual (English by default; other languages are switched on from the admin panel), PWA-enabled, and aims for WCAG 2.1 AA.

The repo root (`..`) holds `docker-compose.yml` (frontend + MySQL + Redis) and another `CLAUDE.md` describing the monorepo. Read that file when work crosses container/infra boundaries.

## Common Commands

```bash
# Dev / build
npm run dev          # http://localhost:3000
npm run build        # production build (runs vue-tsc in production mode)
npm run generate     # static generation (note: admin routes are excluded)
npm run preview      # serve the production build

# Quality gates (run all four before opening a PR)
npm run lint         # ESLint
npm run lint:fix
npm run format:check # Prettier
npm run typecheck    # vue-tsc --noEmit (dev typecheck is disabled in nuxt.config.ts)

# Tests
npm run test                          # Vitest, watch mode
npm run test:run                      # Vitest, single run
npm run test -- tests/unit/foo.test.ts   # single test file (watch)
npm run test:run tests/unit/foo.test.ts  # single test file (one-shot)
npm run test:coverage                 # v8 coverage
npm run test:e2e                      # Playwright
npm run test:e2e:ui                   # Playwright UI runner

# Database (Drizzle / MySQL — needs DB env vars or .env)
npm run db:generate                # emit SQL migrations from schema/
npm run db:migrate                 # drizzle-kit push (apply schema)
npm run db:studio                  # Drizzle Studio
npm run db:seed                    # full seed via tsx + .env
npm run db:seed:management-team    # targeted seed (also: departments, news, events, gallery, videos, reports, publications, offices)
npm run db:seed:media              # composite: news + events + gallery + videos
npm run db:apply                   # apply migrations via tsx (alternative to db:migrate)

# Content crawlers (scrape live site into local DB)
npm run crawl:all                  # news + events + gallery + videos + publications
npm run crawl:news                 # individual crawlers also available
```

Tests run with `happy-dom` and `@nuxt/test-utils`; layout under `tests/unit/`, `tests/integration/`, `tests/e2e/` with shared `tests/setup.ts`.

## Architecture

### Tech stack

- **Nuxt 3** + Vue 3 Composition API (`<script setup lang="ts">` everywhere), strict TypeScript.
- **Nitro** server (`server/`) for API routes and middleware.
- **Drizzle ORM** + **mysql2** pool against **MySQL 8** (despite `better-sqlite3` lingering in `package.json`, the live config is MySQL — see `drizzle.config.ts` and `server/database/index.ts`).
- **Tailwind** with custom Ghana flag palette; `@nuxtjs/color-mode` for system-aware dark mode.
- **@nuxtjs/i18n** with `prefix_except_default` (English at `/`, other languages under their code, e.g. `/ak/`). Which languages are public is a runtime setting — see "i18n" below.
- **PWA** via `@vite-pwa/nuxt` (autoUpdate, runtime caching for Google Fonts).
- **Auth**: JWT (`jsonwebtoken`) + `bcrypt` password hashing; CSRF on mutating public endpoints.
- **Validation**: `zod` and `validator`.
- **Rich text**: TipTap (`@tiptap/vue-3` + starter-kit, link, placeholder extensions) for admin content editing.
- **Charts**: ECharts (`vue-echarts`) for admin analytics dashboards.
- **Redis**: `ioredis` — used for rate limiting and analytics hot counters. Optional; falls back to in-process if `REDIS_URL` is unset.

### Directory map

- `pages/` — file-based routing. `pages/admin/` holds the admin SPA-within-a-site; everything else is public.
- `layouts/` — `default.vue`, `minimal.vue` (and admin layouts under `components/admin/layout/`).
- `components/`
  - `ui/` — design-system primitives (`BaseButton`, `BaseCard`, `BaseModal`, `Badge`, `LoadingSpinner`, etc.) auto-imported as `<Ui*>`.
  - `common/` — site chrome (`AppHeader`, `AppFooter`, `AppNavigation`) auto-imported as `<Common*>`.
  - Feature folders: `home/`, `reports/`, `publications/`, `media/`, `careers/`, `search/`, `seo/`.
  - `admin/` — split into `form/`, `layout/`, `ui/`; auto-imported as `<Admin*>`.
- `composables/` — data + cross-cutting hooks: `useReports`, `usePublications`, `useSearch`, `useNewsletter`, `useFormValidation`, `useAccessibility`, `useLocaleDate`, `useCategoryBadge`, `useSchemaOrg`, plus the admin trio `useAdminAuth` / `useAdminApi` / `useAdminCrud`.
- **Admin notification center** — the bell in the admin header (`components/admin/layout/AdminNotificationCenter.vue`) backed by the `useAdminNotifications` singleton store. It is the one place admins follow long-running work: their own background report and publication uploads (polled from the server, so they survive sign-out), explicit PDF optimizations (`trackOptimization`, polls `optimize-status`), and anything a page reports via `startTask()` (progress → `succeed`/`warn`/`fail`) or `notify()` (one-off). Local entries persist in sessionStorage per user; read state is a set of seen ids in localStorage. Entries that finish while the admin is elsewhere also raise a toast. Mapping/copy lives in `utils/adminNotifications.ts` (English-only, like the rest of the admin). Full history lives at `/admin/notifications` (filters: all / in progress / unread / needs attention) and each entry has a page at `/admin/notifications/[id]` (`notificationPath()`; upload entries are followed live from `upload-jobs/[id]`, so they open even after aging out of the feed). Prefer reporting new long-running admin actions here over adding per-page progress panels. Its polls send `X-Admin-Background: 1` (`BACKGROUND_REQUEST_HEADERS`) so `adminAuth.ts` doesn't count them as user activity — use that header for any new always-on poller.
- **Site pop-ups** — an image (optionally a link) shown in a modal once per full page load of the public site, managed at `/admin/popups` (`content` module; table `popups`, schema `server/database/schema/popups.ts`). Each has an optional start/end (GMT, a missing bound is open-ended), a display time (`displaySeconds`, default 30, max 300) after which it closes itself, and `isDismissible` (default off — no close button, Escape and backdrop clicks ignored). The image is **always exactly 1600 × 800** (`utils/popupImage.ts`): the form uploads it with the `popup` upload type, which the browser checks before sending and the server checks again from the file header (`server/utils/imageDimensions.ts`, EXIF rotation included) before storing it under `/uploads/popups/`; create/update then only accept an image from there (`popupImageError()` in `server/utils/validation.ts`), except that a pop-up saved before the rule may keep the image it already has. The public dialog relies on the fixed 2:1 ratio to open at its final size before the image loads. `<CommonSiteAnnouncement />` in `layouts/default.vue` + `useSiteAnnouncement` fetch `GET /api/announcement` client-side after mount (cached pages can't carry it; the route is cached 30 s per pod, so edits and schedule boundaries land within ~30 s). When several are live, the most recently started wins. The public side says "announcement", not "popup", because ad blockers drop requests with "popup" in the URL. Following the pop-up's own same-tab link skips it on the destination page load.
- **Home page carousel** — managed at `/admin/carousel` (`useAdminCarousel`, dialogs in `components/admin/carousel/`). The public feed (`/api/slideshow` → `HomeHeroSlideshow`) is an automatic feed — the latest N news, next N upcoming events, latest N A-G reports, N per type in `carousel_settings` — adjusted by `carousel_items` overrides: `pinned` items stay on top of the automatic picks (optionally until `pinned_until`, an inclusive UTC date, after which the row is inert), `hidden` items are skipped by the automatic picks, and gallery albums are always pinned with a photo count plus the chosen photo ids (short selections are topped up with the album's earliest photos). The rules are pure functions in `server/utils/carousel.ts`; queries live in `server/utils/carouselStore.ts`. Nothing is stored until the first save — until then the built-in defaults (2/2/2 and `DEFAULT_FEATURED_ALBUMS`) apply, and "Reset to defaults" deletes the rows again. The admin API (`/api/admin/carousel`) replaces the whole configuration on every PUT. Order is fixed: news, events, gallery, reports; kept items before automatic ones. The admin page previews the result by mounting the real `<HomeHeroSlideshow>` with the `preview` slides from the admin API (`slides` + `embedded` props) — so it reflects a change immediately, ahead of the home page cache.
- **Audit Service apps** — CitizensEye, the Audit Recommendations Tracker (tracker.audit.gov.gh) and any other app or website of the Service, managed at `/admin/apps` (`content` module; tables `service_apps` + `service_app_translations`, schema `server/database/schema/service-apps.ts`; content shape, limits, section-item icon list and address rules in `utils/serviceApps.ts`, shared by server and client). Each app has an optional uploaded logo (`logo_url`) shown on its card, on its page and in the admin list; without one the GAS logo (`DEFAULT_APP_LOGO`, `/images/logo-no-bg.png`) is shown — the public API always returns a resolved `logoUrl`, the admin API the raw value. Each app gets a landing page at a **top-level address** (`/citizenseye`, `/tracker`) served by `pages/[slug].vue` — the catch-all for single-segment paths, so anything that is not a published app is the usual 404 (non-slug-shaped paths are turned away before any lookup) — plus a card on the `/apps` hub and the home page band; the header pill, footer and mobile menu link to `/apps`. A page is the app's text (hero, button, closing band) and five optional sections — features, steps, audiences (benefits), highlights, FAQs — each hidden when empty (`components/apps/AppLanding.vue`). English is required; Akan is optional and falls back to English field by field (a section with no Akan items shows the English ones; `mergeAppTranslation()`), and every other language shows English. Public reads (`/api/apps`, `/api/apps/[slug]`, global search, the sitemap source `/api/__sitemap__/apps`) come from a 30 s per-pod cache in `server/utils/serviceAppStore.ts`, invalidated by admin writes (immediate on that pod, ≤30 s on the others). App pages and `/apps` are not page-cached; the home page band follows the home page's 600 s cache. Addresses must not collide with routes: **when you add a top-level page, server route or public folder, add it to `RESERVED_APP_SLUGS`** (`tests/unit/utils/serviceApps.test.ts` fails otherwise). CitizensEye's IP-anonymity carve-out (`ANONYMIZED_IP_ROUTE_PREFIXES` in `utils/analytics/fingerprint.ts`) is keyed on `/citizenseye` and `/api/apps/citizenseye` — move both if its address ever changes. Migration `0013` seeds both apps from `server/database/seeds/data/service-apps.ts` (a test keeps them in step). Deleting an app removes its rows (the audit log keeps a copy); switching off "Published" hides it instead. `/citizenseye/privacy` is still a static page.
- **"The Service" page** — the text of `/about/the-service` is managed at `/admin/the-service` (`organization` module; sidebar: Organization → The Service Page). The layout is fixed in `components/about/TheServiceContent.vue`; the text — title band, "Our Story" (rich text plus the large figure), five lists (timeline, core functions, types of audit, audit-universe entity groups, independence) and the strategic-direction block with its goals, button and optional picture — is one JSON document per language in `page_content` (`page_key` `the-service`; schema `server/database/schema/page-content.ts`, generic store `server/utils/pageContentStore.ts` — reuse the table for the next fixed-layout page rather than adding one). Shape, limits and the **built-in text** are in `utils/theServicePage.ts`, shared by server and client: nothing is stored until the first save (the form starts from `defaultTheServiceContent()`, the wording the page had when it was hard-coded) and "Reset to defaults" deletes the rows. English is required; Akan is optional and falls back to English field by field (a list with no Akan items shows the English ones — `resolveTheServiceContent()`), and every other language shows English. A heading left empty keeps its built-in wording; any other field or list left empty is not shown. Item icons come from `APP_ICON_OPTIONS`. The figures above the audit-universe groups are still site statistics (`about_service`, `/admin/site-stats`). `GET /api/about/the-service` answers from a 30 s per-pod cache invalidated by admin writes, but the page itself is page-cached for an hour, so the admin page has a **Preview** that mounts the real component with the text in the form, unsaved changes included. Global search still lists the page under the fixed title in `server/utils/staticSearchablePages.ts`.
- **A-G report reader** — `components/reports/PdfReader.vue`, shared by A-G reports, bulletins and press statements. Nothing is fetched until the visitor chooses **Read online**; `usePdfLoader` then streams the file once with progress and hands the blob: URL to `components/reports/PdfViewer.vue`, a **pdf.js** viewer (`PDFViewer` from the components build: pages rendered on demand, selectable text layer for screen readers, working links, fit-to-width, zoom, page navigation). So reading works at every screen size and in mobile browsers without a built-in PDF viewer — no `<iframe>`, no width breakpoints; a visible viewer needs a bounded height (the reader gives it `min-h-[80vh]`, or the whole screen in full-screen mode). pdf.js is **not bundled**: `modules/pdfjs-assets.ts` copies the legacy build, worker, viewer CSS, wasm decoders (scanned reports use JBIG2), standard fonts and CMaps out of `pdfjs-dist` into `.nuxt/` and serves them at `/pdfjs/<version>/` (immutable caching; excluded from the PWA precache with `globIgnores`; `pdfjs` is a reserved app slug), and the client loads them on demand through `utils/pdfjsRuntime.ts` from `runtimeConfig.public.pdfjsBaseUrl`. The CSP allows the worker with `worker-src 'self'`. A publication whose file still lives on the previous site (`/api/downloads/publications/[id]` 302s cross-origin; loader status `external`) can't go through pdf.js: it is framed on browsers with a desktop PDF viewer (`canFramePdf`; `frame-src` keeps `https://audit.gov.gh`) and offered as "Open PDF" in a new tab everywhere else. If pdf.js itself fails to load or open the file, the reader falls back to the download.
- **Site languages** — managed at `/admin/languages` (`content` module; adding, removing, renaming and switching a language on/off is admin-only, translating needs `update`). See "i18n" below for how it works.
- `middleware/admin-auth.global.ts` — **client-side** route guard: redirects unauthenticated `/admin/**` traffic to `/admin/login` and bounces logged-in users away from the login page.
- `server/`
  - `api/` — Nitro endpoints. **Public** routes at the top level (`reports/`, `news/`, `publications/`, `vacancies/`, `apps/`, `events`, `gallery`, `tenders`, `regional-offices`, `management-team`, `videos`, `search`, `contact.post`, `newsletter.post`, `csrf.get`). **Admin** routes under `server/api/admin/**` (auth, users, audit-logs, content CRUD, uploads).
  - `middleware/adminAuth.ts` — **server-side** gate. Runs on every `/api/admin/**` request except `/api/admin/auth/login`. Verifies the `Bearer` JWT, looks the user up in `schema.users` filtered by `isActive = true AND deletedAt IS NULL`, and attaches `event.context.auth = { user, token }`. Handlers can rely on that context.
  - `middleware/rateLimit.ts` — paired with `server/utils/rateLimiter.ts`.
  - `database/` — `index.ts` (singleton pool + `getDatabase`/`getPool`/`closeDatabase`/`checkConnection`), `schema/` split by domain (includes `analytics.ts` for request events, rollups, and incidents), `migrations/`, `seeds/`, `seed.ts`. `schema.old.ts` is legacy — don't add to it.
  - `utils/` — JWT, password hashing, CSRF, file upload, audit logging, validation, plus `transform*.ts` DTO shapers (one per domain). **API handlers should return transformed objects, not raw DB rows.**
  - `utils/analytics/` — analytics subsystem: Redis-backed buffered writes, fingerprinting, fuzz-pattern detection, abuse scoring, GeoIP enrichment (optional MaxMind), download tracking.
  - `utils/redis.ts` — singleton Redis client; returns `null` when `REDIS_URL` is unset so callers degrade gracefully.
  - `utils/reportUploadPipeline.ts` + `utils/reportUploadJobs.ts` — **background PDF uploads, for A-G reports and publications** (the job's `kind`; names and the `report_upload_jobs` table date from when only reports came this way). Both may be up to **200 MB** (`PDF_UPLOAD_MAX_BYTES` in `utils/uploadLimits.ts`, shared by the browser check and `uploadConfigs` in `server/utils/fileUpload.ts`) — acceptable only because **this pipeline is the only way either is stored, and it optimizes every one**: `POST /api/admin/reports/upload` and `/publications/upload` (both `handleBackgroundPdfUpload` in `utils/pdfUploadHandler.ts`), and the generic `POST /api/admin/upload` hands `type=report|publication` to the same handler rather than storing the file as sent. Raising the limit means raising the ingress `proxy-body-size` too (`tests/unit/utils/uploadLimits.test.ts` checks the manifests) and re-checking the optimizer's timeouts. Other PDFs (tender documents, upload type `document`) are stored as sent and stay at 10 MB. The upload request only lasts as long as the byte transfer: it spools the PDF, inserts a `report_upload_jobs` row (MySQL, so it survives logouts/session expiry/pod restarts) and returns `{ jobId, url }` immediately. The pipeline then runs detached in the receiving pod — store to Blob → thumbnail → optimize (via the shared `pdfOptimizationScheduler`, which runs at most `PDF_OPTIMIZATION_MAX_CONCURRENT` optimizations per process — default 1 — and queues the rest FIFO) → patch the report or publication row (`applyUploadJobToTarget`) — owning its row through a fencing token (`run_id`): every pipeline write is conditional on it, so a run that lost the job stops instead of clobbering it. Pods are replaced on every deploy, so on SIGTERM running uploads get `DRAIN_GRACE_MS` (20s) and are then handed off: released for resume (`interrupted_at`) if the original is already in storage, failed with `INTERRUPTED` if not. `plugins/reportUploadJobsWatchdog.ts` (every 15s, on every pod) claims released jobs and resumes them from storage (`materializePdfSource`, at most `MAX_UPLOAD_ATTEMPTS` runs), recovers its own host's orphans right after a container restart (OOM, liveness), and treats rows silent past `STALL_TIMEOUT_MS` the same way. Keep `terminationGracePeriodSeconds` in `k8s/frontend/deployment.yaml` above the drain grace. The admin UI polls `GET /api/admin/upload-jobs?mine=true` (the notification center, via `useReportUploadJobs`) and `/upload-jobs/[id]` (modal, create/edit pages). That path belongs to no module — an admin follows their own uploads whichever module they need — so the path-based module gate does not apply and `utils/uploadJobAccess.ts` stands in for it: your own jobs always, other people's only for kinds whose module you hold (`reports` / `content`). (`/api/admin/reports/upload-jobs/**` re-exports the same handlers for pages opened before the move.) Report and publication create/update accept `uploadJobId` to link the row to its job and pull the job's outputs (`utils/reportUploadLink.ts`) — both sides apply idempotently, so it does not matter whether the save or the pipeline finishes first.
  - `utils/pdfOptimizer.ts` — the optimizer itself (qpdf split → classify each page → OCR the scanned ones with Tesseract → merge → Ghostscript, image-only downsampling). **A PDF with bookmarks takes a shorter route**: the split/merge around OCR would drop its outline, so Ghostscript compresses the original as one document instead, which keeps the bookmarks (verified against the result; if any working one were lost the file is left alone with `HAS_BOOKMARKS` — entries that already pointed at a missing page don't count). Its scanned pages then go without OCR and are reported as `ocrSkippedPages` (with `bookmarksKept`) so the admin can choose "Optimize anyway (drops bookmarks)" — `allowDropBookmarks`, the full route. Ghostscript's memory grows with the pages it reads in one run (~1.5 MB per OCRed page), so documents longer than `COMPRESS_RUN_PAGES` (150) are compressed in runs of that many pages and joined — that, not the file size, is what keeps a long scan inside the pod's 1Gi. The per-tool timeouts are sized for 200 MB PDFs; `LONGEST_TOOL_TIMEOUT_MS` feeds the stall watchdog in `pdfOptimizationJobs.ts`, which must wait longer than any single tool may run.
  - `utils/explicitOptimizations.ts` — **explicit PDF optimizations** (edit page "Optimize", bookmark-drop retry; `POST /api/admin/reports/optimize`; A-G reports only). They run in the receiving pod through the same `pdfOptimizationScheduler`, tracked only in memory plus the Redis job mirror (`utils/pdfOptimizationJobs.ts`), and are deliberately not resumed elsewhere (a resume restarts from scratch, and the admin is following it). On SIGTERM `plugins/pdfOptimizationShutdown.ts` interrupts every one still queued or running at once: aborts the run (nothing is written to storage after that), reports it `INTERRUPTED`, releases its file claim and flushes the mirror, while the endpoint turns new requests away with a retryable 503 (`SERVER_RESTARTING`). A run already pushing its result to storage may still finish, and its real outcome then replaces `INTERRUPTED`. Both drains register through `utils/shutdownSignals.ts`.
  - `utils/blobStorage.ts` — singleton Azure Blob client (env-gated like `redis.ts`). Report PDF **uploads** (`fileUpload.ts` `report` config, `backend: 'blob'`) write here, and `/api/downloads/{reports,publications}/[id]` stream from Blob via `tryBlobSource()`, **falling back to on-disk `public/pdf` per-file** when Blob is unconfigured or the object is missing. `fileUrl` stays `/pdf/reports/...` either way — the storage backend is swappable behind the download indirection. `blobKeyFromFileUrl()` is the traversal-safe key derivation. Migrate existing files with `npm run pdf:migrate-blob` (idempotent).
  - `api/downloads/reports/bulk.get.ts` — **bulk report download**. On `/reports` visitors tick reports (`ReportsSelectToggle` on each card, selection held in `useReportBulkDownload` via `useState`, so it survives paging and filters) and download them as one ZIP from the sticky `ReportsBulkDownloadBar`. `GET /api/downloads/reports/bulk?ids=3,7,12` streams the archive straight from storage, one file at a time, through `utils/zipStream.ts` — nothing is buffered or spooled, and PDFs are copied through uncompressed, so the pod's memory and CPU stay flat and the exact `Content-Length` is known up front (the browser shows progress and rejects a cut-off archive). `&check=1` runs the same validation and returns a JSON summary instead; the page asks first so problems show in the page, then hands the real URL to the browser as a normal download. Limits live in `utils/bulkReportDownload.ts` (shared by client and server): `BULK_REPORT_MAX_FILES` (25) and `BULK_REPORT_MAX_BYTES` (1 GB). Rate limiting is in `middleware/rateLimit.ts`: a ZIP takes one unit of the per-minute download window and **one per report** of the hourly window (`consumeMultiWindowRateLimit`, all-or-nothing, so a refused ZIP costs nothing) — the same budget single downloads use; a check spends none of it. Keep `BULK_REPORT_MAX_FILES` ≤ `RATE_LIMITS.downloadHourly.limit`. Each report sent is logged to `download_events` (`recordBulkDownload`), so per-report counts match single downloads. Reports that are unpublished or whose file is missing are left out and reported as `unavailable`.
  - `middleware/00-analytics.ts` — captures per-request telemetry (runs before `adminAuth.ts` and `rateLimit.ts` due to `00-` prefix).
  - `routes/healthz.ts` + `routes/readyz.ts` (logic in `utils/healthProbes.ts`) — the Kubernetes probes. `/healthz` (startup + liveness) answers from the event loop alone; `/readyz` (readiness) adds a timeboxed `SELECT 1` on the pool, shared across concurrent requests and cached for 1s. Both skip the analytics and rate-limit middleware. Keep them free of SSR, Redis and anything slow: report optimization shares the pod's CPU quota, and a liveness probe that times out restarts the container, killing in-flight uploads and optimizations.
  - `plugins/analyticsBuffer.ts` — Nitro plugin that periodically flushes the analytics buffer to MySQL.
  - `plugins/` — Nitro server plugins.
- `scripts/crawlers/` — `cheerio`-based scrapers for bootstrapping the DB from the live site (news, events, gallery, videos, publications, report covers). Run via `npm run crawl:*`.
- `types/` — shared TS types: `index.ts` (domain), `admin.ts` (admin panel).
- `utils/` — client-side helpers (e.g. `iconMap.ts`).
- `i18n/locales/` — `en.json` (source text), `ak.json` (bundled Akan) and `overrides.ts` (loads admin-entered translations). **Update `en.json` and `ak.json` together** when adding user-facing copy.
- `assets/css/` — Tailwind entry and global styles.
- `public/` — static assets including PWA icons.

### Auth flow (two layers — keep them in sync)

1. **Server gate** (`server/middleware/adminAuth.ts`): every `/api/admin/**` request must carry a valid JWT for an active, non-deleted user. Handlers read `event.context.auth.user`.
2. **Client guard** (`middleware/admin-auth.global.ts` + `useAdminAuth`): protects `/admin/**` pages and steers redirects.

If you add a new admin endpoint, **don't bypass the server middleware** — it's pathname-driven (`/api/admin/`). New admin pages need only live under `pages/admin/`; the global middleware picks them up automatically.

### Nitro route rules (`nuxt.config.ts`)

- **DB-backed public pages are cached in-process** (production only; dev renders every request). Their rules use `cachedPage(ttl)` → `pageCacheRule()` (`server/utils/pageCache.ts`), a Nitro `cache` rule with stale-while-revalidate: 600 s for `/`, reports, media, careers and the publications index; 3600 s for `/contact`, the `/about/*` pages and publication details. The TTLs live in `CACHED_PAGE_TTLS` at the top of `nuxt.config.ts` (including the exact-match pages' `_payload.json` routes — keep those in sync; the config explains why they're explicit) and `localizedRules()` repeats them under every catalogue language prefix. Each pod renders a given URL at most once per TTL, then serves the stale copy while re-rendering in the background, so admin edits show up after about one TTL. **Don't use `isr`** — only the Vercel/Netlify presets cache on it; on our node-server build it rendered every request.
- A cached render sees **no request headers or cookies** and its response is replayed to every visitor, so SSR output on these pages must depend only on the URL — load per-visitor or live data client-side (as `useLiveEvents` does). `server/plugins/pageCache.ts` re-keys every response (cached or fresh) to that request's CSP nonce, sends `Cache-Control: private, no-cache` without validators (nonce'd HTML must never sit in a shared cache), and won't store a render that sets a cookie or whose `useFetch`/`useAsyncData` failed transiently — 5xx, 429 or no response (flagged by `plugins/page-cache.server.ts`) — those are served uncached, and on a background refresh the last good copy is kept.
- The cache store is an in-memory LRU (`nitro.storage.cache`, 32 MB ≈ 150 pages) shared with the public API caches below. It's per pod, keyed by full URL including the query string, and starts empty after a deploy or restart. Size it against the pod memory limit (512Mi; the app alone uses ~300–400 MB).
- Public API responses are cached at the edge with stale-while-revalidate (5 min for `reports`/`news`/`publications`/`events`, longer for `team` and `regional-offices`). When you change a transform or response shape, remember consumers may receive stale data for up to ~10 min.
- `/api/admin/**` has `cache: false` — admin always sees fresh data.
- `/admin/**` sets `X-Robots-Tag: noindex, nofollow` and is excluded from prerender. The admin is English-only: `modules/admin-routes.ts` removes the per-language copies of its routes (`/ak/admin/...`).
- Strict global security headers (CSP, HSTS, X-Frame-Options, Permissions-Policy) are applied to every route — be deliberate if a feature needs to relax them.

### Component & composable conventions

- Auto-import prefix matches the folder: `components/common/AppHeader.vue` → `<CommonAppHeader />`, `components/ui/BaseCard.vue` → `<UiBaseCard />`, `components/admin/form/Input.vue` → `<AdminFormInput />`. Use the prefixed name; don't add manual imports.
- Props/emits are typed with `defineProps<T>()` / `defineEmits<T>()`.
- Data fetching lives in composables that return reactive state (`{ items, loading, error, fetch* }`). Page components should call composables, not `$fetch` directly, so caching/error UX stays consistent.
- `useAdminCrud` is the generic CRUD hook for admin list/detail/edit pages — prefer extending it over hand-rolling per-entity hooks.

### Styling

Tailwind config (`tailwind.config.ts`) defines:

- `primary` / `ghana-green` `#006B3F`
- `secondary` / `ghana-red` `#CE1126`
- `accent` / `ghana-gold` `#FCD116`

Typography: Open Sans (body), Plus Jakarta Sans (headings) via `@nuxtjs/google-fonts` variable fonts. Dark mode is class-based with no suffix (`classSuffix: ''`).

### i18n

- `defaultLocale: 'en'`, strategy `prefix_except_default`. English routes have no prefix; every other language lives under its code (`/ak/`, `/ee/`).
- Use `$t('key')` in templates or `useI18n()` in script. Add new copy to `i18n/locales/en.json` **and** `ak.json`.
- **Languages are a runtime setting.** `utils/languageCatalog.ts` lists every language the site _can_ be offered in; all of them get routes at build time (that is the only way @nuxtjs/i18n can serve a locale), so offering a language outside the catalogue means adding an entry there and deploying. Which catalogue languages are _added_ and _enabled_ lives in the `languages` table and is managed at `/admin/languages`. English is built in. Everything else — Akan included — is **off until an admin switches it on** (migration `0012` seeds Akan as added-but-disabled).
- **Enforcement**: `server/middleware/01-locale-gate.ts` 302-redirects any request under a disabled language prefix to the English page (in front of the page cache), `middleware/locale-enabled.global.ts` does the same for in-app navigation, and `server/plugins/sitemapLanguages.ts` drops disabled languages from the sitemap. `useI18n().locales` therefore lists the whole catalogue — to offer visitors a language (switcher, hreflang) use **`useSiteLanguages()`**, which holds the enabled ones (SSR'd into the payload by `plugins/site-languages.ts`, refreshed once in the browser after mount because cached pages can be an hour old).
- **Translations** are edited at `/admin/languages/[code]`: every key of `en.json` next to its translation, with search, section/status filters, placeholder checks (`{count}` kept?), JSON import/export, and progress per language. Entries are rows in `ui_translations` (`locale`, dotted `message_key`, `value`) and take precedence over the language's bundled file (only Akan ships one); `i18n/locales/overrides.ts` is each non-English locale's last message file and loads them from `GET /api/i18n/messages/[locale]`. A message a language lacks falls back to English (`i18n/i18n.config.ts`). Saves are rejected if the text would not compile as a vue-i18n message (stray `{`, `}`, `@`, `|` — `messageSyntaxProblem()` in `utils/i18nMessages.ts`).
- All lookups go through `server/utils/languageStore.ts`, which caches per pod for 30 s and never throws on the public path: if the database can't be read the site is English-only. So a change is immediate on the pod that handled it, ≤30 s on the others, and visible in already-cached pages after their TTL (the switcher itself updates within ~30 s).
- This covers **interface text only**. Database content (news, reports, …) still has its own `en`/`ak` translation tables and `AdminTranslationTabs`; other languages show that content in English.

### Environment

Local dev reads `ghana-audit-service/.env` (see `.env.example`). When running via root `docker-compose.yml`, the container env is templated from the root `.env` — they're separate files.

Required for the server to function:

- `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` (defaults to `localhost:3306` / `root` / `ghana_audit_service` if unset — fine for local Docker, dangerous in prod).
- `JWT_SECRET` (admin auth will be unsafe with the placeholder).
- `NUXT_API_SECRET` and the `NUXT_PUBLIC_*` vars for site identity.

Optional:

- `REDIS_URL` — enables shared rate limiting and analytics buffering. Without it, both degrade to in-process fallbacks.
- `AZURE_STORAGE_CONNECTION_STRING` + `AZURE_BLOB_CONTAINER` — store report/publication PDFs in private Blob instead of the container image. Both unset → on-disk `public/pdf` fallback (legacy/local). Both set → uploads + downloads use Blob.
- `UPLOAD_TMP_DIR` — where admin uploads are spooled while streaming in (default: OS temp dir). Uploads never buffer whole files in memory; see `utils/fileUpload.ts`. A 200 MB PDF needs that much here, plus about three times as much in the OS temp dir while it is optimized.
- `PDF_OPTIMIZATION_MAX_CONCURRENT` — A-G report optimizations allowed to run at once per server process (default 1; the rest queue). Each keeps ~2 cores busy while it OCRs, inside the web pod, so raise it only together with the pod's resources (`k8s/frontend/deployment.yaml`).
- `ANALYTICS_IP_SALT` — salt for hashing IPs in analytics (raw IPs are never stored).
- `ANALYTICS_RETENTION_DAYS` — days to keep raw `request_events` (default 30).
- `ANALYTICS_GEOIP_DB_PATH`, `ANALYTICS_ASN_DB_PATH` — paths to MaxMind GeoLite2 mmdb files for geo enrichment.

### Pre-commit

Husky + lint-staged: `*.{js,ts,vue}` → `eslint --fix` + `prettier --write`; `*.{json,css,md,yml,yaml}` → `prettier --write`. Don't `--no-verify` unless explicitly asked.

`npm install` / `npm ci` in this directory installs the hook. `.git` lives at the repo root, so the `prepare` script runs `cd .. && husky` (plain `husky` prints `.git can't be found` here and skips setup). The hook is `../.husky/pre-commit` at the repo root; it `cd`s back into this directory before running lint-staged. Existing clones need one `npm install` (or `npm run prepare`) to pick the hook up.

### Gotchas

- **MySQL 8 `ONLY_FULL_GROUP_BY`**: All non-aggregated SELECT columns must be in GROUP BY or wrapped in an aggregate (`MAX`, `ANY_VALUE`). This includes columns from LEFT JOIN subqueries even when they're functionally determined. Always verify raw SQL queries.
- **Drizzle `.select()` aliases aren't emitted in SQL**: `.select({ myAlias: sql`...` })` maps `myAlias` as a JS key only — don't reference it in `.orderBy(sql`myAlias`)`. Instead, store the expression in a variable and embed it in both `.select()` and `.orderBy()`.
- **`DUAL` is a MySQL reserved word**: Don't use it as a table alias in `sql` template literals — Drizzle won't backtick-quote it. Use `_stub` or similar.
- **mysql2 types**: `types/mysql2-overrides.d.ts` adds a permissive `execute(sql, values?: unknown[])` overload because mysql2 v3.22+ excludes `undefined` from `ExecuteValues`. Object.entries on Zod-inferred translation objects produces `unknown` values that don't match.
- **Admin pages are client-only rendered** (`ssr: false` in routeRules). Auth state lives in localStorage via `useAdminAuth().init()` (a `.client.ts` plugin) — SSR would always render the unauthenticated state causing hydration mismatches.
- **`vi.mock()` is hoisted above all declarations**: Factory functions must use `function` declarations (hoisted) not `const` (temporal dead zone). Imports after `vi.mock` are fine — Vitest hoists the mock above them.
- **Nitro virtual modules break in Vitest**: Imports from `nitropack/runtime` fail outside the Nitro server context. Tests must `vi.mock('nitropack/runtime', ...)` before importing source that uses them.
- **Uploaded images and IPX**: IPX (`/_ipx`, i.e. `<NuxtImg>`) only reads files under the build's `.output/public`. Runtime uploads are there in k8s only because the uploads share is also mounted at `.output/public/uploads`; Blob-backed report thumbnails never are, and under Docker Compose or a plain `node .output/server/index.mjs` no upload is. So render uploaded images through **`UiBaseImage`**, not `<NuxtImg>` directly: it tries IPX, then the plain URL (served by `server/routes/uploads/**` from disk or Blob), then `fallbackSrc`, then a placeholder. NuxtImg's server-rendered `onerror` marker is blocked by the CSP (no inline handlers), so `UiBaseImage` also checks on mount for an image that failed before hydration; `tests/setup.ts` makes happy-dom report images as still loading so that check doesn't fire in component tests.
- **Nitro `compressPublicAssets` triples PDFs**: it gzip+brotli-compresses every `application/pdf` in `public/` (Nitro's hardcoded compressible-MIME list) for ~0% gain, since PDFs are already compressed. `scripts/strip-pdf-precompression.mjs` (wired as `postbuild`/`postgenerate`) deletes the `.pdf.gz`/`.pdf.br` siblings from `.output/public`. This is why the Docker image was 8GB.

## Conventions worth remembering

- **Branch prefixes** (from `CONTRIBUTING.md`): `feature/`, `fix/`, `refactor/`, `docs/`, `test/`, `chore/`. **Commit format**: `<type>(<scope>): <description>` (conventional commits).
- **Pre-PR gate**: `npm run test:run && npm run lint && npm run format:check && npm run typecheck` — all four must pass.
- **Accessibility is a hard requirement** (WCAG 2.1 AA). Government site — semantic HTML, ARIA labels, keyboard nav, color contrast.
- **Don't return raw DB rows** from API routes; pipe them through `server/utils/transform*.ts`.
- The legacy `IMPLEMENTATION_PLAN.md`, `IMPROVEMENTS.md`, `NEW_FEATURES.md` files are **historical** — code is the source of truth.
