# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Repository Layout

This repo is a small monorepo wrapping a single application with its infrastructure:

- `ghana-audit-service/` — the Nuxt 3 app (frontend + Nitro server + Drizzle/MySQL data layer + admin panel). Has its own `CLAUDE.md` with app-specific guidance — **read it when working inside that directory**.
- `docker-compose.yml` — root-level orchestration: three services (frontend, MySQL 8, Redis 7) on the `gas-network` bridge.
- `k8s/` — Kustomize manifests for AKS: `base/` (shared, every object stage-labelled), `overlays/staging` (`gas-staging`, test.audit.gov.gh) and `overlays/production` (`gas-production`, audit.gov.gh), `templates/` (envsubst-only Secrets and Jobs — never in a kustomize build), `scripts/` (`render.sh`, ordered `deploy.sh`, data/secret copy helpers), `cluster/` (cert-manager, ingress-nginx, issuer, storage classes — plain YAML, no Helm). Base also carries the GeoLite2 update CronJob + PVC for visitor geolocation. Both environments share the `website` cluster. See `k8s/README.md` and `k8s/cluster/README.md`.
- `init-db/01-init.sql` — MySQL bootstrap (currently mounted via the commented-out volume in `docker-compose.yml`; uncomment to use).
- `.env.example` — root-level env vars consumed by `docker-compose.yml` (DB creds, public site config, JWT secret, Redis URL, analytics salt, optional Sentry DSN and MaxMind GeoIP paths). The app has a separate `ghana-audit-service/.env.example` for local non-Docker dev.
- `PLAN.md`, `component-reusability-plan.md` — historical planning docs, not authoritative; treat the code as the source of truth.

## Common Commands

### Running the full stack via Docker

```bash
docker compose up --build      # frontend on :3000, MySQL on :3306, Redis on :6379
docker compose down            # stop; add -v to also wipe the mysql-data and redis-data volumes
```

Frontend healthcheck hits `http://localhost:3000/healthz` (event loop only — no SSR, DB or Redis); MySQL healthcheck uses `mysqladmin ping`; Redis healthcheck uses `redis-cli ping`.

Redis is optional for local dev — if `REDIS_URL` is unset, the rate limiter and analytics buffer degrade to in-process fallbacks.

### Running the app locally (most day-to-day work)

All app commands run from `ghana-audit-service/`. See that directory's `CLAUDE.md` for the full list. The most common:

```bash
cd ghana-audit-service
npm run dev                    # http://localhost:3000
npm run typecheck              # vue-tsc --noEmit
npm run lint                   # ESLint
npm run test:run               # Vitest (single run)
npm run test -- path/to/x.test.ts   # single test file in watch mode
npm run test:e2e               # Playwright e2e
npm run db:generate            # drizzle-kit: emit SQL migrations from schema
npm run db:migrate             # drizzle-kit push (applies schema to DB)
npm run db:studio              # Drizzle Studio UI
npm run db:seed                # seeds via tsx + .env
npm run db:seed:management-team # targeted seeds also available for departments, news, events, gallery, etc.
npm run db:apply               # run migrations via tsx (alternative to db:migrate)
npm run crawl:all              # scrape news, events, gallery, videos, publications from the live site
```

The app expects a reachable MySQL. Easiest path: `docker compose up mysql -d` from the repo root, then `npm run dev` inside `ghana-audit-service/`.

## Architecture (cross-cutting)

### Two env-var surfaces

There are two `.env` files and they are **not** interchangeable:

- Root `.env` — read by `docker-compose.yml` to template container env. Variables here flow into the frontend container as `DB_*`, `NUXT_PUBLIC_*`, `JWT_SECRET`, etc.
- `ghana-audit-service/.env` — read directly by Nuxt/Nitro and `drizzle-kit` when running outside Docker. `drizzle.config.ts` and `server/database/index.ts` both fall back to `localhost:3306` / `root` if unset.

When changing DB connectivity or JWT, update the relevant file (or both, if you run in both modes).

### Data layer

- ORM: **Drizzle** targeting **MySQL 2** (`drizzle-orm/mysql2`). Schema lives in `ghana-audit-service/server/database/schema/` split by domain (`audit-reports`, `news`, `media`, `careers`, `events`, `publications`, `offices`, `tenders`, `users`, `organization`, `page-content`, `analytics`). The aggregated export is `schema/index.ts`.
- Connection: singleton pool in `server/database/index.ts` (`getDatabase()` / `getPool()` / `closeDatabase()`).
- Migrations: `drizzle-kit generate` writes to `server/database/migrations/`; `drizzle-kit push` applies. `drizzle.config.ts` is the source of truth for credentials during migration commands.
- Despite `better-sqlite3` being in dependencies, the live config is MySQL — don't get misled by stale references in older docs.

### API surface

Nitro routes under `ghana-audit-service/server/api/`:

- **Public** routes (e.g. `news`, `publications`, `reports`, `vacancies`, `apps`, `gallery`, `events`, `tenders`, `regional-offices`, `management-team`, `departments`, `videos`, `search`, `contact.post`, `newsletter.post`, `csrf.get`) — open, no auth.
- **Admin** routes under `server/api/admin/**` — gated by `server/middleware/adminAuth.ts`, which requires a `Bearer` JWT (verified via `server/utils/jwt.ts`) and looks up the user in `schema.users` to confirm they are still active and not soft-deleted (`isActive=true AND deletedAt IS NULL`). The authenticated user is attached to `event.context.auth`. Only `/api/admin/auth/login` is exempt.
- DTO shaping happens in `server/utils/transform*.ts` files — keep DB rows out of API responses; route handlers should return transformed objects.

### Analytics & abuse detection

A server-side analytics subsystem captures per-request telemetry, rolls up route stats, and scores suspicious traffic:

- **Capture**: `server/middleware/00-analytics.ts` logs every non-static request into a Redis-backed buffer (falls back to in-process if Redis is absent).
- **Storage**: `server/database/schema/analytics.ts` defines `request_events` (raw log with hashed IPs, never raw IPs), rollup tables, and incident records. Retention is controlled by `ANALYTICS_RETENTION_DAYS` (default 30).
- **Scoring/detection**: `server/utils/analytics/` — fingerprinting, fuzz-pattern matching, probing-path detection, abuse scoring.
- **Admin dashboards**: `server/api/admin/analytics/` exposes overview, route detail, bot detection, fuzz attempts, incidents. The frontend uses **ECharts** (`vue-echarts`) for visualization.
- **Abuse tab** (`/admin/analytics/abuse`): opens with last-24h figures against the day before (`abuse-summary`, shared via `useAbuseSummary()` with the badge on the sidebar's "Abuse" link and a card on the Analytics overview), each a button that filters what's below; then incidents over time by severity; the leaderboard, whose rows open to show why a visitor scored what it did (`bot_signatures.reasons`) and where an editor marks it safe, forces it abusive or returns it to automatic, with a note; the incident timeline (warning + critical by default, repeats grouped per kind, severity, IP and hour, 50 per page); the fuzz leaderboard; and failed admin sign-ins by targeted account (`details.userId` on `failed_login`). Everything reloads every minute as background requests, and can be paused. A classification blocks nothing: "Download abusive IPs" (`bots/export`) is how it reaches a firewall. The detector records `signature_abusive` once when a visitor becomes abusive — never for one a person decided (older rows use `crawl_burst`) — and its last run in `analytics_task_runs`, which the tab shows. `analytics:abuse-alerts` emails critical incidents (admin lockouts, SQL-injection / path-traversal payloads) to `ANALYTICS_ALERT_EMAILS` every 15 minutes; it needs SMTP, starts from "now", and claims each batch through `analytics_task_runs.cursor_id` so one pod sends. `request_events` keeps only a hash of the User-Agent; the capture middleware keeps one string per hash (`server/utils/analytics/uaSamples.ts`, Redis or in-process, not on CitizensEye routes) so the detector can fill `bot_signatures.ua_sample`. Severity is a text column that sorts alphabetically, so pick the worst or order by it only through `server/utils/analytics/severity.ts`.
- **Optional enrichment**: GeoIP via MaxMind (`ANALYTICS_GEOIP_DB_PATH`, `ANALYTICS_ASN_DB_PATH`) — disabled if the mmdb files aren't mounted. The loader re-checks the files every 15 min, so files that appear or change later are picked up without a restart. In production the `geoip-update` CronJob (`k8s/jobs/geoip-update-cronjob.yaml`) downloads them onto `gas-geoip-pvc`; it needs the `MAXMIND_ACCOUNT_ID` / `MAXMIND_LICENSE_KEY` secrets, and lookups also need the ingress-nginx Service on `externalTrafficPolicy: Local` so real client IPs reach the app (see `k8s/README.md`). Kubelet probes (`kube-probe/*` with no `X-Forwarded-For`) are not recorded.

### Auditors-General (serving and past)

The serving Auditor-General (`/admin/auditor-general` — home page message, `/about/auditor-general`, and the current card on `/about/past-auditors-general`) and the list of past holders (`/admin/past-auditors-general`, tables `past_auditors_general` + `past_ag_translations`) are admin-managed. "Move to Past Auditors-General" hands the office over: it adds the past entry and switches the serving record off until the successor is entered. No holder is hard-coded anywhere in the app — keep it that way. Details in the inner CLAUDE.md, "Auditors-General, serving and past".

### Offices and contact details

Offices are admin-managed at `/admin/offices`; each can have several phone numbers and email addresses, a physical and a postal address, a digital address, working hours and a map location (latitude/longitude — an embedded OpenStreetMap map and a "View on map" link on `/contact`, previewed on the same map in the form; the CSP's `frame-src` allows `www.openstreetmap.org` for it). The office of type **Head Office** is the organisation's public contact: its details are every phone number, email, address and working hours the public site shows — `/contact`, the footer, the header bar and mobile menu, the legal pages, the structured data, the error page (`/api/site-contact` → `useSiteContact()`); no page writes one out, and a unit test keeps it that way. The details the site used to hard-code were written into the head office by migration `0020` and remain only as the fallback for when no head office can be read. Details in the inner CLAUDE.md, "Offices and the public contact details".

### Audit Service apps (CitizensEye, Tracker, …)

The Service's other apps and websites are admin-managed at `/admin/apps` (tables `service_apps` + `service_app_translations`). Each gets a landing page at a top-level address (`/citizenseye`, `/tracker`) via the catch-all `pages/[slug].vue`, and a card on the `/apps` hub, which the header, footer, mobile menu and home page link to. Adding a top-level page means reserving its name in `RESERVED_APP_SLUGS` (`utils/serviceApps.ts`). Details in the inner CLAUDE.md, "Audit Service apps".

### Photo gallery

Albums and their pictures are admin-managed at `/admin/gallery`. Opening a picture on `/media/gallery/[slug]` shows it in a viewer the size of the site's pop-ups, on a stage that is the same for every picture (scaled to fit, never cropped), with the picture's description — or the album's, when the picture has none — and its place in the album ("3 / 24"). A picture's description is optional and is its only text (`gallery_image_translations.caption`); admins write it on the album page or while uploading, and file names are never shown. Details in the inner CLAUDE.md, "Photo gallery".

### Seasonal theme

Festive decorations are managed at `/admin/seasonal-theme` (table `seasonal_theme`, one row per theme). Each theme is its own set-up, on its own tab, with its own switch, dates, greeting, effects and look: **Christmas** (snow, string lights, a greeting; "Festive effects" button) and the **Website launch** (a confetti burst when a visitor arrives and/or falling confetti in rectangles, streamers and flag stars, flag bunting, a welcome with a gold "New website" label; "Celebration effects" button). When both are live, visitors see the launch. Like pop-ups, the theme is read in the browser after load (`GET /api/seasonal-theme`, 30 s cache), so cached pages need no change and edits show within ~30 s. Visitors can turn the decorations off (per theme). Snow and confetti never run for reduced-motion or Data Saver visitors, the arrival burst is over within 4.5 s, and CitizensEye pages never load the theme. Details in the inner CLAUDE.md, "Seasonal theme"; design and plan in `docs/superpowers/`.

### "The Service" page

The text of `/about/the-service` is admin-managed at `/admin/the-service` (table `page_content`, one JSON document per language; shape and built-in text in `ghana-audit-service/utils/theServicePage.ts`). Nothing is stored until the first save — the page shows its built-in text until then. Details in the inner CLAUDE.md, "The Service page".

### Site statistics

Every figure in a stat display on the public site — the home page counters, "Who We Are" on `/about`, and the grids on `/about/the-service`, `/about/past-auditors-general`, `/about/departmental-profile` and `/about/management-team` — is admin-managed at `/admin/site-stats` (table `site_stats`). No page hard-codes a figure, and a unit test keeps it that way. A figure can be entered manually, pulled from the HR application, or set to follow another figure so a shared number (staff, districts, years of service) is changed once. The set of figures is fixed (`ghana-audit-service/utils/siteStats.ts`); adding one takes a migration. Details in the inner CLAUDE.md, "Site statistics".

### Offices on the Contact page

"Our Offices Nationwide" on `/contact` lists the regional and district offices by region. The Head Office is not repeated there (it is the page's "Get In Touch" section), and sectors, branches and units — organisational units the management-team admin uses — are not listed. Where each office type goes is one table in `ghana-audit-service/utils/officeDirectory.ts`; a new office type needs an entry there. Details in the inner CLAUDE.md, "Offices on the Contact page".

### Strategic Plan 2026-2030

The Plan is offered for download on `/publications/strategic-plan` (a site document: `ghana-audit-service/utils/siteDocuments.ts`, which also names its cover image). What it says about the Service — mission, vision, philosophy, strategic goals, core values, guiding principles — is quoted on the home page, `/about`, that page and "The Service" page from one place, `ghana-audit-service/utils/strategicPlan.ts`; don't retype those statements in a page. A revised PDF needs a new file name (the uploads share is only ever added to). Details in the inner CLAUDE.md, "Strategic Plan statements" and `utils/fileDownload.ts`.

### Content crawlers

`ghana-audit-service/scripts/crawlers/` contains `cheerio`-based scrapers (`crawl-news.ts`, `crawl-events.ts`, `crawl-gallery.ts`, `crawl-videos.ts`, `crawl-publications.ts`, `crawl-report-covers.ts`) for bootstrapping the DB from the existing live site. Run individual crawlers or `npm run crawl:all`.

### Frontend conventions (summary — see inner CLAUDE.md for details)

- Nuxt 3 + `<script setup lang="ts">`, auto-imported components prefixed by their folder (`<UiBaseCard />`, `<CommonAppHeader />`, `<AdminLayout... />`).
- Composables in `composables/` are the data-fetching layer (e.g., `useReports`, `usePublications`, `useAdminApi`, `useAdminAuth`, `useAdminCrud`).
- i18n via `@nuxtjs/i18n` with `prefix_except_default` (English at `/`, other languages under their code, e.g. `/ak/`). Languages other than English are **off until an admin enables them** at `/admin/languages`, where interface text is also translated (tables `languages`, `ui_translations`; catalogue of offerable languages in `utils/languageCatalog.ts`). When adding user-facing copy, update **both** `i18n/locales/en.json` and `i18n/locales/ak.json`. Details in the inner CLAUDE.md, "i18n".
- Tailwind theme uses Ghana flag colors (`primary`/`ghana-green` `#006B3F`, `secondary`/`ghana-red` `#CE1126`, `accent`/`ghana-gold` `#FCD116`).

### Deployment

Pushing to `main` runs `.github/workflows/deploy.yml`: CI quality gate → build + push images (tagged with the SHA) → `deploy-k8s.yml` applies the **staging** overlay via `k8s/scripts/deploy.sh`. **Production** is a manual promotion of an already-built SHA (`deploy-production.yml`, gated by the `production` environment's reviewers). Docker Compose remains available for local development. Runbooks: `k8s/README.md`, `docs/deployment/cutover.md`.

Report and publication PDFs may be up to 200 MB (`PDF_UPLOAD_MAX_BYTES`, `ghana-audit-service/utils/uploadLimits.ts`), and every one is optimized after upload; the ingress `proxy-body-size` (both overlays and the prelaunch component) must stay above that limit — a unit test checks it. That optimization (Ghostscript/Tesseract) runs inside the frontend pod, and anything that kills the container cuts in-flight uploads and optimizations short. So the frontend's startup/liveness probes hit `/healthz` (event loop only) and readiness hits `/readyz` (adds a MySQL ping) — never an SSR page. The container is sized (250m/512Mi requests, 2 CPU/1Gi limits) for one optimization at a time (`PDF_OPTIMIZATION_MAX_CONCURRENT=1` in `gas-config`), and the HPA scales down slowly. Change resources and that variable together; see "Frontend probes" and "Frontend resources and PDF optimization" in `k8s/README.md`.

### Dependency management

- Major version bumps (Nuxt 3→4, TypeScript 5→6, vue-router 4→5) are intentionally deferred — don't upgrade them without explicit approval.
- Vitest is on 5 (with `@nuxt/test-utils` 4). `vite` is a direct devDependency pinned to 7 so tests run on the same Vite major as Nuxt 3's builder — without it npm hoists Vite 8 for Vitest. Move it only together with Nuxt.
- `npm update` within semver range is safe and should be run periodically. Always run the full quality gate (`typecheck`, `lint`, `test:run`) after updates — semver-compatible type changes can still break `vue-tsc`.

### Pre-commit

The app uses Husky + lint-staged (`*.{js,ts,vue}` → eslint --fix + prettier; `*.{json,css,md,yml,yaml}` → prettier). The hook is `.husky/pre-commit` at the repo root, installed by `npm install` / `npm ci` in `ghana-audit-service/` (its `prepare` script runs `cd .. && husky`). Don't bypass hooks unless explicitly asked.

## Conventions from CONTRIBUTING.md

- Branch prefixes: `feature/`, `fix/`, `refactor/`, `docs/`, `test/`, `chore/`.
- Conventional commit format: `<type>(<scope>): <description>`.
- Before opening a PR: `npm run test:run`, `npm run lint`, `npm run format:check`, `npm run typecheck` (all from `ghana-audit-service/`).
- Accessibility target is **WCAG 2.1 AA** — this is a government site; semantic HTML, ARIA, keyboard nav, and contrast are non-negotiable on UI changes.
