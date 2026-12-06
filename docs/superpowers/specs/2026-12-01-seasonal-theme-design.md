# Seasonal Theme (Christmas) — Design Spec

**Date:** 2026-12-01
**Status:** Implemented on `ccr-d6741913-nkjade` (2026-12-01); staging QA pending
**Branch:** `feature/seasonal-theme`
**Implementation plan:** `docs/superpowers/plans/2026-12-01-seasonal-theme.md`

## Goal

Let admins decorate the public website for a festive season — Christmas first — and take the decorations down again from the admin panel. There is one switch plus optional start and end dates, so the theme can be set up once and then switches itself on and off. The decorations are falling snow, string lights along the top bar and a short greeting.

Visitors can turn the moving decorations off. None of it may get in the way of reading, keyboard or screen-reader use, or page speed, or weaken the site's WCAG 2.1 AA commitment.

## Decisions (confirmed)

| Question        | Decision                                                        | What it means for the build                                                                                                                                                               |
| --------------- | --------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Scope           | A general **seasonal theme**, with Christmas as its first theme | The admin page is called "Seasonal Theme". A theme is a preset in code (`utils/seasonalTheme.ts`), so Independence Day (6 March) or New Year is a later code addition, with no migration. |
| Who manages it  | **Editors with the Content area**, like pop-ups                 | `read` permission to view and `update` to save, in the `content` module. Every save goes in the audit log.                                                                                |
| Effects         | **All three**: snowfall, string lights, greeting line           | Each effect can be switched off separately in the admin.                                                                                                                                  |
| Dates this year | **15 Dec 2026 – 6 Jan 2027**, Ghana time (GMT)                  | Stored as 15 Dec 00:00 → 7 Jan 00:00 GMT (the end is exclusive). Target: in production around 11 December, then scheduled ahead of time.                                                  |

## Constraints (verified against the codebase)

1. **Public pages are page-cached and shared between visitors.** `CACHED_PAGE_TTLS` in `nuxt.config.ts` caches database-backed pages for 600–3600 s, and a cached render may depend only on the URL. So the theme cannot be part of the server-rendered HTML — switching it off would take up to an hour to show. Instead it is read in the browser after the page loads, the way the pop-up is (`/api/announcement`, `composables/useSiteAnnouncement.ts`).
2. **Content Security Policy** (`security.headers.contentSecurityPolicy` in `nuxt.config.ts`): `script-src 'self' 'nonce-…'`, `connect-src 'self'`, `worker-src 'self'`.
   - No animation libraries loaded from a CDN, and no workers built from `blob:` URLs. Everything is bundled.
   - No new CSP source is needed. `style-src` already allows inline styles, and `img-src` already allows `data:`.
3. **The global reduced-motion rule only reaches CSS** (`@media (prefers-reduced-motion: reduce)` in `assets/css/tailwind.css`). It freezes CSS animations (the lights) but not a `requestAnimationFrame` loop (the snow). The snow code must check the preference itself.
4. **WCAG requirements:**
   - 2.2.2 Pause, Stop, Hide (Level A): anything that moves for more than 5 seconds alongside other content needs a way to pause, stop or hide it.
   - 2.3.1 Three Flashes (Level A). The accessibility statement also promises "No content flashes more than three times per second" (`pages/accessibility.vue`).
   - 1.4.3 contrast for the greeting text, and 4.1.2 name, role and value for the visitor control.
5. **Colours** (WCAG contrast ratios, computed):

   | Pair                                               | Ratio  | Consequence                                                    |
   | -------------------------------------------------- | ------ | -------------------------------------------------------------- |
   | White on the green top bar (`#FFFFFF` / `#006B3F`) | 6.61:1 | The greeting text is white.                                    |
   | Gold on the green top bar (`#FCD116` / `#006B3F`)  | 4.49:1 | Fails AA for small text, so gold is not used for the greeting. |
   | Red on green (`#CE1126` / `#006B3F`)               | 1.18:1 | Bulbs need a dark ring to show on the green bar.               |
   | Gold on white (`#FCD116` / `#FFFFFF`)              | 1.47:1 | Bulbs need a dark ring to show on the white header.            |
   | White on white                                     | 1:1    | In light mode, flakes need a faint grey edge.                  |

6. **Stacking order (z-index):**
   - The sticky header is `z-sticky` (200) and contains the mobile menu and the language dropdown.
   - The full-screen PDF reader is `z-[300]` (`components/reports/PdfReader.vue`).
   - Dialogs are `z-modal-backdrop` / `z-modal` (400 / 500).
   - Snow at 150 falls over page content and behind all of these.
7. **Admin permission guards:**
   - `tests/unit/utils/modules.test.ts` fails if a folder under `server/api/admin/` has no entry in `PATH_MODULE_MAP` (`server/utils/modules.ts`).
   - Admin pages are gated in the browser by `ADMIN_PAGE_MODULES` (`composables/useAdminAuth.ts`).
8. **Migrator image.** The `migrator` stage of the `Dockerfile` copies `server/database/schema/` but only selected files from `utils/`. So the new schema file may import from `utils/` with `import type` only, which is removed at build time.
9. **Ad blockers** have already dropped requests with "popup" in the URL (which is why the pop-up endpoint is `/api/announcement`). Keep "popup", "banner" and "ad" out of the new URL, component names and CSS class names.
10. **CitizensEye anonymity.** `/citizenseye` promises visitors that their IP address is anonymised (`ANONYMIZED_IP_ROUTE_PREFIXES`, `server/utils/analytics/fingerprint.ts`). But when such a page calls another endpoint from the browser, that request is logged under the endpoint's own route, with the raw IP.
    - So those pages must not request the theme. Decorations don't belong on the anonymous reporting page anyway.
    - The same gap already exists for `/api/announcement` and `/api/i18n/languages`. Fixing that is out of scope here, but it is worth a separate look.
11. **Reserved addresses.** No new top-level page, server route or `public/` folder is added (the public API is under `/api`, which is already reserved), so `RESERVED_APP_SLUGS` does not change.
12. **Existing features already cover the content side.** A greeting card (an image) can be a pop-up (`/admin/popups`), and a Christmas message can be pinned to the home carousel (`/admin/carousel`). This feature only adds the decorations — no images or articles.

## Approach

```
/admin/seasonal-theme ──PUT──▶ /api/admin/seasonal-theme ──▶ seasonal_theme (one row)
                                                                   │
  browser, after page load (when idle)                             ▼
  components/seasonal/Effects.vue ──GET──▶ /api/seasonal-theme (cached 30 s per pod)
              │                                │  { theme: null } unless live
              ▼                                ▼
  useSeasonalTheme() state ──▶ snow (layout) · lights, greeting, button (top bar)
              ▲
  visitor's device and choices: reduced motion, Data Saver, high contrast,
  forced colours, the "Festive effects" button (localStorage, per season)
```

- **One settings row**, not a list like pop-ups, because there is only ever one season at a time.
  - `page_content` was considered and rejected: it holds per-language page text, not a scheduled setting.
  - The `carousel_settings` singleton is the precedent.
- **The server decides whether the theme is live; the browser decides how much of it to show.** The API returns nothing unless the theme is live. The browser then drops whatever the visitor's settings or the current page rule out.
- **Nothing extra downloads when the theme is off**, apart from one tiny cached request per full page load. The snow code is a separate chunk that only loads when snow is shown.

## Files Changed

Paths are relative to `ghana-audit-service/`.

| File                                                                       | Change                                                                                                                              |
| -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `utils/seasonalTheme.ts`                                                   | **New.** Theme presets, types, defaults, schedule status, season dates and key, greeting language fallback, pages without the theme |
| `utils/snowfall.ts`                                                        | **New.** The snow's numbers (flake count, movement), separate from the canvas                                                       |
| `server/database/schema/seasonal-theme.ts` (+ `schema/index.ts`)           | **New.** Table `seasonal_theme`                                                                                                     |
| `server/database/migrations/0023_seasonal_theme.sql` (+ `meta/`)           | **New**, generated by drizzle-kit                                                                                                   |
| `server/utils/seasonalThemeStore.ts`                                       | **New.** Load and upsert the row                                                                                                    |
| `server/utils/transformSeasonalTheme.ts`                                   | **New.** Public and admin DTOs                                                                                                      |
| `server/utils/validation.ts`                                               | `seasonalThemeSchema`; the pop-ups' link rule is extracted so both can use it                                                       |
| `server/api/seasonal-theme.get.ts`                                         | **New.** Public read                                                                                                                |
| `server/api/admin/seasonal-theme/index.ts`                                 | **New.** Admin GET and PUT                                                                                                          |
| `server/utils/modules.ts`                                                  | Add `'seasonal-theme': 'content'`                                                                                                   |
| `nuxt.config.ts`                                                           | Route rule caching `/api/seasonal-theme` for 30 s                                                                                   |
| `types/index.ts`, `types/admin.ts`                                         | DTO types                                                                                                                           |
| `composables/useSeasonalTheme.ts`                                          | **New.** Shared state, loading, the visitor rules                                                                                   |
| `components/seasonal/{Effects,Snowfall,Lights,Greeting,EffectsToggle}.vue` | **New**                                                                                                                             |
| `layouts/default.vue`                                                      | Mount `<SeasonalEffects />`                                                                                                         |
| `components/common/AppHeader.vue`                                          | A slot for the greeting and button, plus the lights, in the top bar                                                                 |
| `tailwind.config.ts`                                                       | `zIndex.seasonal: '150'`                                                                                                            |
| `i18n/locales/en.json`, `ak.json`                                          | `seasonal.*` strings                                                                                                                |
| `pages/admin/seasonal-theme/index.vue`                                     | **New.** Admin page                                                                                                                 |
| `components/admin/layout/AdminSidebar.vue`                                 | Content → "Seasonal Theme" (+ `sparkles` icon)                                                                                      |
| `composables/useAdminAuth.ts`                                              | `ADMIN_PAGE_MODULES` entry                                                                                                          |
| `pages/accessibility.vue`                                                  | One line about seasonal decorations                                                                                                 |
| `CLAUDE.md` (root and app)                                                 | Feature notes                                                                                                                       |
| Tests                                                                      | See the Testing Plan                                                                                                                |

## Detailed Design

### 1. Data model

`seasonal_theme` is a singleton table (`id` = 1). No row means the theme is off: the row is written on the first save, and nothing is seeded.

| Column                       | Type                                          | Notes                                                                                                 |
| ---------------------------- | --------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `id`                         | `int` PK                                      | Always 1 (`SEASONAL_THEME_ID`)                                                                        |
| `is_enabled`                 | `boolean` not null, default false             | The admin's on/off switch                                                                             |
| `theme`                      | `varchar(40)` not null, default `'christmas'` | A key of `SEASONAL_THEMES`. It is a varchar, so a new theme needs no migration.                       |
| `starts_at`, `ends_at`       | `datetime` null                               | GMT. An empty bound means no limit; the start is inclusive and the end exclusive.                     |
| `effects`                    | `json` not null                               | `{ snow: { enabled, pages: 'home' \| 'all' }, lights: { enabled }, greeting: { enabled } }`           |
| `greeting_en`, `greeting_ak` | `varchar(120)` null                           | At most 80 characters are accepted (`SEASONAL_GREETING_MAX_LENGTH`); the column leaves room to spare. |
| `greeting_link_url`          | `varchar(500)` null                           | A path on this site or an http(s) URL (the pop-ups' rule)                                             |
| `updated_by`                 | `int` FK → `users.id`, on delete set null     |                                                                                                       |
| `updated_at`                 | `datetime`                                    | Set to the current time on every update                                                               |

The effects JSON is cleaned up when it is read (`normalizeSeasonalEffects()`), so a malformed or older value can't break a page: anything unreadable counts as off.

### 2. Shared rules — `utils/seasonalTheme.ts`

These are used both by the server (validation, DTOs) and by the browser (effects, admin form):

- **`SEASONAL_THEME_KEYS = ['christmas'] as const`** and the **`SEASONAL_THEMES`** presets: a label and the theme's usual dates (Christmas: 15 Dec → 7 Jan, which covers all of 6 January).
- **`seasonalThemeStatus(settings, now)`** → `'off' | 'scheduled' | 'live' | 'ended'`. It calls `getPopupStatus()` (`utils/popupStatus.ts`), so pop-ups and the theme can never read a schedule differently.
- **`seasonDates(theme, now)`** — the preset's dates for the season that `now` falls in, or the next season once that one has ended. This drives the admin's one-click fill:
  - 1 Dec 2026 → 15 Dec 2026 00:00 – 7 Jan 2027 00:00 GMT.
  - 6 Jan 2027 → the same season.
  - 7 Jan 2027 → the 2027–28 season.
- **`seasonKey(theme, startsAt, now)`** → for example `christmas-2026`: the year of the start date, or of the current season's start when no start date is set. It identifies the season for a visitor's "turn off" choice, so the choice lasts through New Year and resets next year.
- **`seasonalGreetingText(greeting, locale)`** — the Akan text on Akan pages when there is any; English everywhere else. This is the rule all database content follows.
- **`seasonalThemeExcluded(path)`** — pages that never show or request the theme: `/citizenseye`, with or without a language prefix (via `splitLocalePrefix()` from `utils/languageCatalog.ts`). A unit test keeps this in step with `ANONYMIZED_IP_ROUTE_PREFIXES`.
- **`defaultSeasonalThemeSettings(now)`** — what the admin form starts from: switched off, Christmas, this season's dates, all three effects on (snow on the home page only), and the greeting "Season's Greetings from the Ghana Audit Service".

### 3. Public API — `GET /api/seasonal-theme`

```ts
interface SeasonalThemeResponse {
  theme: PublicSeasonalTheme | null;
}
interface PublicSeasonalTheme {
  key: "christmas";
  season: string; // 'christmas-2026'
  endsAt: string | null; // ISO; a page left open drops the decorations at this time
  snow: { pages: "home" | "all" } | null;
  lights: boolean;
  greeting: { en: string; ak: string | null; linkUrl: string | null } | null;
}
```

- `theme` is null unless the theme is live **and** shows at least one effect. A greeting switched on with no English text counts as off.
- Both languages are returned, so switching language needs no second request and the route cache holds a single entry.
- The endpoint never fails. Any error is logged (`logError('seasonal-theme', …)`) and answered with `{ theme: null }`, because a decoration must never break a page.
- Route rule `{ cache: { maxAge: 30, swr: false } }`, turned off in dev, the same as `/api/announcement`. Each pod queries the database at most once every 30 s, so changes and schedule boundaries reach visitors within about 30 s, on their next full page load.
- Rate limiting needs no change: it is per IP and per path (100 requests a minute).

### 4. Admin API — `/api/admin/seasonal-theme`

- **`GET`** (`read` permission) returns `{ isStored, updatedAt, settings }`. While `isStored` is false, `settings` holds the defaults.
- **`PUT`** (`update` permission) validates with `seasonalThemeSchema`, upserts row 1 and returns the same shape. A validation failure returns 400 with field errors, as elsewhere. The rules:
  - `theme` is a known key; the dates parse; the end is after the start.
  - `greetingEn` is required while the greeting is on. Both greetings are trimmed and at most 80 characters.
  - `greetingLinkUrl` is a path on this site or an http(s) URL.
  - When the theme is switched on, at least one effect is on.
- **Audit log:** entity `seasonal_theme`, id null (a singleton, like `the_service_page`).
  - The first save is logged as `create`, with `after` only.
  - Later saves are logged as `update`, with `createChangesObject(before, after)`.
- **Module:** `content` (`PATH_MODULE_MAP['seasonal-theme']`). Editors (`update`) can save; viewers see the page read-only.
- **No DELETE:** switching off is a setting, and the stored greeting and dates are worth keeping for next year.

### 5. Loading on the public site

- `<SeasonalEffects />` sits in `layouts/default.vue`, next to `<CommonSiteAnnouncement />`.
- After the page mounts and the browser is idle, it calls `useSeasonalTheme().load()`. Idle means `requestIdleCallback`, with a `setTimeout` fallback for Safari.
- Excluded pages (§2) don't load the theme. A visitor who arrives on one gets the theme on the first other page they open.
- `load()` sends one request per full page load (a module-level flag, as in `useSiteAnnouncement`). In-app navigation keeps what was loaded (`useState('seasonal-theme')`).
- The server render never includes decorations, because the state is null during SSR. So there is no hydration mismatch, and cached pages still depend only on the URL.
- The admin area (it has its own layout) and `error.vue` (it has its own header) never load the theme.

### 6. What each visitor sees

| Situation                                                                | Snow                      | Lights  | Greeting | "Festive effects" button |
| ------------------------------------------------------------------------ | ------------------------- | ------- | -------- | ------------------------ |
| Live, default settings                                                   | Home page (or every page) | Glowing | Yes      | Yes, pressed             |
| The visitor turned the effects off                                       | –                         | –       | Yes      | Yes, not pressed         |
| The device prefers reduced motion                                        | –                         | Still   | Yes      | Yes                      |
| Data Saver is on                                                         | –                         | Still   | Yes      | Yes                      |
| The site's high-contrast mode, or Windows high-contrast (forced colours) | –                         | –       | Yes      | –                        |
| `/citizenseye` pages                                                     | –                         | –       | –        | – (no request is made)   |
| Off, scheduled, ended, or the request failed                             | –                         | –       | –        | –                        |

- The greeting is ordinary text, so it stays even when the decorations are off.
- A page left open past `endsAt` drops everything at that time; the browser checks its clock once a minute. The server stops returning the theme at the end regardless.
- Reduced motion and forced colours are watched live, so changing the device setting takes effect without a reload.

### 7. Snowfall — `components/seasonal/Snowfall.vue`, `utils/snowfall.ts`

- **The canvas:**
  - One `<canvas>`, `position: fixed; inset: 0`, `z-seasonal` (150), `pointer-events: none`, `aria-hidden="true"`, `print:hidden`, `data-testid="seasonal-snow"`.
  - Its drawing size comes from its own box (`getBoundingClientRect()`), not `100vw`, which includes the scrollbar and would add a horizontal one.
  - A `contained` prop makes it fill its parent instead (for the admin preview).
- **Loaded lazily** (`<LazySeasonalSnowfall>`): visitors who don't see snow never download it.
- **Flakes:**
  - Radius 1–3.5 px, falling at 20–70 px/s (bigger flakes fall faster), with a gentle sideways sway, at opacity 0.55–0.95.
  - A flake that leaves the bottom starts again just above the top.
- **Count:** one flake per 16,000 px² of screen, at least 10 and at most 70. Low-power devices get at most 30: 4 or fewer CPU cores, or a touch-first pointer (`(pointer: coarse)`).
- **Animation:**
  - At most 30 frames per second (`useRafFn` with `fpsLimit`).
  - One frame moves the flakes by at most 0.1 s worth, so returning to the tab doesn't make them jump.
  - Paused while the tab is hidden (`useDocumentVisibility`).
  - Resized when its box changes (`useResizeObserver`, debounced 200 ms). Canvas resolution is capped at twice the CSS size.
- **Colour:** white. In light mode each flake also gets a faint slate edge (`rgba(100, 116, 139, 0.55)`, 0.75 px), so it shows on the white page.
- **Home page rule:** "home page only" means the home page in any language (`route.path === localePath('/')`).
- **No library:** CDN scripts are blocked by the CSP, and the snow needs only a few dozen lines.

### 8. String lights — `components/seasonal/Lights.vue`

- **Placement:**
  - A strip across the bottom edge of the green top bar, half over the bar and half over the white header.
  - It is absolutely positioned (the top bar becomes `relative`), so nothing moves when it appears.
  - `aria-hidden`, `pointer-events-none`, `print:hidden`.
- **Bulbs:**
  - A thin dark wire plus four layers of bulbs: Ghana red, gold, a light green and white.
  - Each layer is a repeating radial gradient with a dark ring, so every bulb shows on both the green bar and the white header.
  - There is a bulb every 32 px, and each colour layer is offset 8 px from the last.
- **Glow:**
  - Opacity goes from 0.45 to 1 over 2.4 s and back (`alternate`), with the layers staggered by 0.6 s.
  - That is a slow fade, nowhere near three flashes a second.
- **`animated` prop:** when false, the bulbs stay still. The global reduced-motion rule would also freeze them.

### 9. Greeting — `components/seasonal/Greeting.vue`

- One line in the green top bar, in white (6.61:1) at `text-sm`. If it doesn't fit it is cut short with an ellipsis, with the full text in `title`.
- It is rendered as text, never as HTML.
- **Optional link:**
  - Internal paths go through `NuxtLink` and `localePath`; external URLs are plain links.
  - The admin form asks for wording that says where the link goes (WCAG 2.4.4), for example "Read the Auditor-General's Christmas message".
- English is required and Akan optional; other languages show English (§2).

### 10. Header placement (no layout shift)

The top bar's row is `flex justify-between`, holding the contact links (hidden below `md`) and the controls. A new **slot** is placed between them. The server always renders it, empty until the theme arrives:

- Classes `min-w-0 flex-1 flex items-center gap-2`, with its content centred from `md` up.
- Below `md` it is `order-last` with its content at the right. So the language switcher and "Our Apps" stay at the left edge, exactly where they are today.
- It holds the greeting and the button. After load, only the slot's own content changes:
  - The contact links and the controls never move.
  - The button (24 px) is no taller than the controls already in the bar, so the bar doesn't grow.

The lights are absolutely positioned and the snow is a fixed overlay, so nothing on the page shifts (CLS stays 0).

### 11. Visitor control — `components/seasonal/EffectsToggle.vue`

- **Markup:**
  - A `<button type="button">` with a sparkles icon and the accessible name "Festive effects" (`seasonal.effects`).
  - `aria-pressed` is true while the effects are on. The tooltip reads "Turn off festive effects" or "Turn on festive effects".
  - The name never changes; `aria-pressed` carries the state.
- **Size:** a 24 px box (`p-1`, 16 px icon) with the existing `touch-target-area` class for a 44 px hit area. White on green, with the same focus ring as the other top-bar controls.
- **When it shows:**
  - Shown while the theme has snow or lights and high-contrast or forced-colours mode isn't hiding them.
  - It is in the top bar on every screen size. That bar is part of the sticky header, so the button can be reached from anywhere on the page (WCAG 2.2.2).
- **Storage:**
  - Turning the effects off stores the season key in `localStorage` (`gas-seasonal-effects-off`); turning them on removes it.
  - No cookie is set (cached pages never set one), and nothing is sent to the server.

### 12. Admin page — `/admin/seasonal-theme`

In the sidebar: Content → **Seasonal Theme**, after Pop-ups, with a `sparkles` icon. The page uses the `admin` layout and is English only, like the rest of the admin.

1. **Status line** (`role="status"`), showing the saved settings with `seasonalThemeStatus()`. It re-checks every 30 s, so "Scheduled" turns into "Live" on screen. Its messages:
   - "Off — visitors see no decorations."
   - "Scheduled — the decorations go up on 15 Dec 2026, 00:00 GMT."
   - "Live — showing until 7 Jan 2027, 00:00 GMT."
   - "Ended — the end date has passed."
   - A warning when the theme is on with no end date: "No end date — the decorations stay up until someone switches them off."
2. **Theme and dates:**
   - A switch, "Show the seasonal theme".
   - A theme select (Christmas).
   - Start and end with `UiDateTimePicker` (`mode="datetime"`), with "Ghana time (GMT)" help text.
   - Two buttons: "Use Christmas season dates (15 Dec – 6 Jan)" (`seasonDates()`) and "Clear dates".
3. **Effects:**
   - Falling snow, with "Home page only" or "Every page".
   - String lights.
   - Greeting: English, Akan, optional link, with a counter up to 80 characters.
4. **Preview:** the real components, using the form's values including unsaved changes.
   - A mock green top bar with `<SeasonalLights>` and `<SeasonalGreeting>`, over a box with `<SeasonalSnowfall contained>`.
   - A switch to stop the preview's animation.
   - This is the same approach as the previews on the "The Service" page and the carousel.
5. **Save:**
   - Only users with `update` permission can save; viewers get a read-only form.
   - An unsaved-changes guard (`useUnsavedChanges`) and a toast on success.
   - The note: "Visitors see changes within about 30 seconds, on their next page load."

### 13. Interface text

- `i18n/locales/en.json` gets a `seasonal` group: `effects` "Festive effects", `turnOff` "Turn off festive effects", `turnOn` "Turn on festive effects".
- `ak.json` gets the same keys, in Akan from the translator.
  - If the wording isn't ready when this merges, leave the keys out of `ak.json` (Akan pages then fall back to English) and enter them at `/admin/languages/ak` once they are.
  - Don't copy the English text into `ak.json`.
- The greeting itself is admin content (§9).

### 14. Performance budget

- **When off:** one small JSON request per full page load, sent when the browser is idle and cached for 30 s on the server. The composable and header components that always load add a few KB.
- **When on:**
  - The snow code downloads as its own chunk.
  - One canvas with at most 70 flakes (30 on phones and low-power devices), at most 30 frames a second, paused in hidden tabs.
  - The lights are five elements, animating opacity only.
- **No layout shift** (§10).
- **No new fonts or images:** the lights are CSS gradients.

### 15. Security and privacy

- **Security:**
  - No new CSP source and no `v-html`.
  - Link URLs are validated as for pop-ups.
  - Saving needs `update` permission and the `content` module, and every save is audit-logged.
- **Privacy:**
  - No cookies. There is one `localStorage` entry, and only when a visitor turns the effects off.
  - Use of the button is not tracked.
  - CitizensEye pages neither request nor show the theme (constraint 10).

## Accessibility Checklist

| WCAG                              | How it is met                                                                                                 |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| 1.1.1 Non-text content            | Decorations are `aria-hidden`; the button has a text name                                                     |
| 1.4.3 Contrast (minimum)          | The greeting is white on green, 6.61:1                                                                        |
| 1.4.4 Resize text / 1.4.10 Reflow | The greeting stays on one line and is cut short at narrow widths; the decorations add no horizontal scrolling |
| 2.1.1 Keyboard                    | Native button; the decorations ignore the pointer and never take focus                                        |
| 2.2.2 Pause, Stop, Hide           | The "Festive effects" button in the sticky header, plus reduced motion respected automatically                |
| 2.3.1 Three Flashes               | A 4.8 s glow cycle on small areas, with no blinking                                                           |
| 2.4.4 Link purpose (in context)   | The admin form asks for greeting wording that names the link's destination                                    |
| 2.4.7 Focus visible               | The same focus ring as the other top-bar controls                                                             |
| 4.1.2 Name, role, value           | A fixed name plus `aria-pressed`                                                                              |
| 2.5.8 Target size (WCAG 2.2)      | A 24 px box with a 44 px hit area                                                                             |

## Scope Exclusions

- No sound (WCAG 1.4.2, and unwelcome on a government site).
- No changes to the logo or coat of arms. Decorations sit around official insignia, never on it.
- No themes other than Christmas yet (see "Adding a theme later"), and no list of pre-scheduled occasions: one settings row covers one season at a time.
- No greeting image or article — those are what pop-ups and the carousel are for (constraint 12).
- No decorations in the admin area (except the preview), on `error.vue` or on CitizensEye pages.
- No fix here for the existing raw-IP logging of `/api/announcement` and `/api/i18n/languages` from CitizensEye pages (constraint 10). That is a separate issue.

## Testing Plan

**Unit (Vitest):**

1. `utils/seasonalTheme.ts`:
   - Status boundaries: the start is inclusive, the end exclusive, and "off" overrides the dates.
   - `seasonDates` on either side of New Year, `seasonKey`, the greeting fallback and effects normalisation.
   - Excluded paths, including with a language prefix, checked against `ANONYMIZED_IP_ROUTE_PREFIXES`.
2. `utils/snowfall.ts` — the flake-count limits and scaling, falling and wrapping, and the step cap.
3. Validation:
   - The end is after the start; the greeting is required while it is on; at least one effect is on while the theme is on.
   - The 80-character limit; unsafe links and unknown themes are refused.
4. Transforms:
   - The public DTO is null when off, scheduled or ended, or with no effects; the greeting is null without English text; no admin fields leak.
   - The admin DTO holds the defaults before the first save.
5. Public handler: the live DTO; `{ theme: null }` with no row; and `{ theme: null }` plus a log line when the database throws. These tests use the real handler with a fake MySQL driver, as `tests/unit/server/api/admin/offices/list.test.ts` does.
6. Store — the read selects row 1, and the save is a single `insert … on duplicate key update`.
7. Admin handler:
   - A viewer can read but not save (403).
   - An editor's save upserts and writes a `create` and then an `update` audit entry.
   - Validation errors are 400 with field errors.
8. Permission guards — `modules.test.ts` and `adminPageModules.test.ts` cover `seasonal-theme`.
9. `useSeasonalTheme`:
   - One request per page load, and none on excluded pages.
   - Reduced motion, Data Saver, high contrast and forced colours behave as in §6.
   - The opt-out applies per season (last season's doesn't carry over).
   - The greeting falls back to English, and everything stops at `endsAt`.
10. Components:
    - The button's name, `aria-pressed` and toggling.
    - The lights are hidden from screen readers, and their animation class follows `animated`.
    - The greeting renders text or a link, never HTML.
    - Snow is only mounted when allowed.

**End-to-end (Playwright, `tests/e2e/seasonal-theme.spec.ts`).** `/api/seasonal-theme` is answered by `page.route`, so no database is needed:

1. A live theme gives the snow canvas, the greeting and a pressed button.
2. `reducedMotion: 'reduce'` gives the greeting but no snow.
3. The button removes the snow, and it is still off after a reload.
4. No CSP violations with the effects on.
5. Snow appears on the home page only by default (not on `/reports`).

**Manual (staging):**

1. Phones: Chrome DevTools with 4× CPU throttling and a real low-end Android. Scrolling stays smooth.
2. A screen reader (NVDA or VoiceOver) announces only the greeting and the button.
3. Light, dark, high-contrast and Windows high-contrast modes.
4. Admin: schedule a start a few minutes ahead and check that it switches on by itself within about 30 s of the start.
5. The full quality gate: `npm run test:run`, `npm run lint`, `npm run format:check`, `npm run typecheck`.

## Rollout

1. **Merge** → staging (test.audit.gov.gh). Migration `0023` creates the empty table, so the site looks unchanged.
2. **QA on staging** following the Testing Plan, then switch the theme off again.
3. **Promote** the SHA to production (`deploy-production.yml`), aiming for about 11 December.
4. **Schedule it:**
   - An editor opens `/admin/seasonal-theme`, presses "Use Christmas season dates", writes the greeting and switches the theme on.
   - The status shows "Scheduled".
   - It switches itself on at 00:00 GMT on 15 December and off at 00:00 on 7 January.
5. **Next year:** open the page, press the dates button, check the greeting and save.

## Adding a Theme Later

1. Add the key to `SEASONAL_THEME_KEYS` and a preset to `SEASONAL_THEMES` (label and usual dates).
2. If it needs a new effect (for example confetti in the flag colours for 6 March):
   - Add it to `SeasonalEffects` and `normalizeSeasonalEffects()`.
   - Add a component and a switch on the admin page.
   - Falling-particle effects can reuse `utils/snowfall.ts` with another shape and set of colours.
3. No migration is needed: `theme` is a varchar and `effects` is JSON.

## Addendum — Website launch theme (2026-12-02)

A second theme to celebrate the launch of the new website. It follows "Adding a Theme Later", with one change to the model: themes can now be combined.

### Decisions (confirmed 2026-12-02)

| Question               | Decision                                                                                                                                       | What it means for the build                                                                                  |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Launch effects         | **All four:** a confetti burst when a visitor arrives, confetti falling the whole time, flag bunting along the top bar, and a welcome greeting | Two new effects, `confetti` and `bunting`, each switched on or off separately                                |
| Overlap with Christmas | **Allow combining**                                                                                                                            | Every effect works with every theme. The go-live date isn't set yet and may fall inside the Christmas dates. |

### What changed

- **Themes are starting points.** A preset gives the greeting, dates and effects the form starts from, and names the season a visitor's "off" belongs to. Switching theme in the admin brings the new theme's greeting, effects and dates only where the form still has the previous theme's.
- **`launch` preset ("Website launch"):**
  - One-off dates: from the start of the day it is set up, for 14 days (`dates.kind: 'event'`).
  - Greeting: "Welcome to the new Ghana Audit Service website".
  - Starts with the burst, the bunting and the greeting.
  - The Christmas preset is unchanged (`dates.kind: 'annual'`).
- **Effects JSON** gains `confetti: { burst, continuous, pages }` and `bunting: { enabled }`.
  - If they are missing they read as off.
  - Validation defaults them, so an admin page loaded before the deploy can still save.
  - The lights and the bunting hang from the same edge. Validation refuses both together; if both are stored anyway, `normalizeSeasonalEffects()` lets the bunting win.
  - No migration is needed.
- **Confetti** (`utils/confetti.ts`, `components/seasonal/Confetti.vue`): pieces in the flag colours (red, gold, green, and the black of the star).
  - The **burst** has 120 pieces (60 on low-power devices). All are launched within 1.2 s, and each clears the screen within 2.2–2.8 s of its launch, so the burst is over within 4.5 s on any screen.
  - The component also stops at 4.5 s whatever happens. That keeps the burst under the 5 s after which WCAG 2.2.2 asks for a pause control.
  - It plays once per visit and season (sessionStorage `gas-seasonal-burst-shown`), on whichever page the visitor lands.
  - The **continuous** fall has at most 45 pieces (20 on low-power devices), falls at 40–90 px/s, and follows the snow's home-page-or-every-page rule.
  - It is drawn after any burst has finished.
- **Bunting** (`components/seasonal/Bunting.vue`):
  - An SVG pattern of red, gold and green pennants with a dark edge, and the black star on the gold one.
  - It hangs from the top bar's bottom edge into the header's top padding, so nothing moves.
  - It never moves, so it needs no motion check.
- **What each visitor sees** (additions to §6):
  - Reduced motion or Data Saver: no confetti; the bunting stays.
  - "Festive effects" turned off: no bunting and no confetti; the greeting stays.
  - High contrast or forced colours: no decorations at all.
- **Public DTO:** adds `confetti: { burst, continuous, pages } | null` and `bunting: boolean`.
- **Admin page:**
  - The theme select offers "Website launch".
  - The dates button names each theme's dates: "Use Christmas season dates (15 Dec – 6 Jan)" or "Use the next two weeks (…)".
  - New switches "Confetti burst when a visitor arrives" and "Falling confetti" (with "where the confetti falls").
  - "Along the top bar" is one choice: nothing, string lights or flag bunting.
  - The preview shows the bunting and the confetti, with "Play the arrival burst".

### Accessibility

- **Burst:** under 5 s, plays once per visit, and is skipped with reduced motion. The "Festive effects" button stops it at once.
- **Bunting:** it never moves. Its dark edges keep the gold visible on the white header (gold on white alone is 1.47:1).
- **Confetti:** the pieces are small and only turn over as they fall, so there is no flashing (WCAG 2.3.1).

### Testing

- **Unit tests:**
  - The confetti engine, including whole bursts simulated on four screen sizes at the extremes of their random values. Every one finishes within 4.5 s.
  - The presets and the launch dates; the normaliser (bunting wins); validation (defaults for older forms, lights with bunting refused, a burst alone counts as an effect); the DTO.
  - The composable: the burst once per visit, reduced motion, the visitor's off choice, the confetti's pages, high contrast.
  - The components: confetti, bunting, and `Effects` (burst, then the continuous fall).
  - The admin page: what a theme switch brings and keeps, the top-bar choice, the preview.
- **End-to-end** (`tests/e2e/seasonal-theme.spec.ts`, "Website launch theme"):
  - The burst plays and is gone within 6 s.
  - It plays once per visit.
  - Reduced motion: no confetti, and the bunting stays.
  - "Festive effects" takes down the bunting and the confetti but keeps the welcome.

### Rollout

When the go-live date is set, an editor does one of two things:

- Chooses "Website launch", presses "Use the next two weeks", checks the welcome greeting (and its link, for example to a news article about the new site) and switches it on.
- If go-live falls inside the Christmas dates, keeps Christmas and adds the burst (or swaps the lights for the bunting) and a combined greeting.

## Addendum — The launch as its own theme (2026-12-06)

The product owner decided that the "Website launch" theme must be different from Christmas in three ways. This **replaces** the 2026-12-02 decision to combine any effect with any theme, and with it the rule that the lights and the bunting exclude each other.

| Decision                       | What changed                                                                                                                                                                 |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Its own settings and dates** | Each theme is its own set-up: its own row in `seasonal_theme` (`SEASONAL_THEME_IDS`: christmas 1, launch 2), switch, dates, greeting and effects.                            |
| **Only its own effects**       | Christmas offers snow, lights and a greeting. The launch offers confetti (burst and/or continuous), bunting and a greeting.                                                  |
| **Its own look**               | The launch has its own visitor button ("Celebration effects", a rocket). Its greeting starts with a gold "New website" label, and its confetti includes streamers and stars. |

### Data and API

- **Migration `0024`:**
  - First moves a launch row saved under the old single row to its own id (`UPDATE … SET id = 2 WHERE id = 1 AND theme = 'launch'`).
  - Then makes `theme` unique.
- **The admin API:**
  - `GET /api/admin/seasonal-theme` returns every theme (`{ themes: AdminSeasonalTheme[] }`, in `SEASONAL_THEME_KEYS` order). A theme that has never been saved shows its defaults (`defaultSettingsForTheme`).
  - `PUT` saves only the theme named in its body.
  - The audit entry is recorded against that theme's row: `create` on its first save, `update` after.
- **Effects a theme doesn't offer** are switched off on save and on read (`restrictEffectsToTheme`). So a form loaded before this change, or a stale row, can't show them.
- **`GET /api/seasonal-theme`** keeps its shape. It returns the live theme with the highest `priority` that still shows something (`themesByPriority()`), so the launch wins over Christmas while both are live.

### Public site

- **The visitor button** takes its icon, name and tooltips from the live theme's preset (`toggle`). It keeps a fixed name per theme, with `aria-pressed` for the state.
- **The greeting** takes an optional gold label (`badge`, from `greetingBadgeKey`):
  - Gray-900 on gold, 11.9:1. It turns white in the site's high-contrast mode, where the gold darkens.
  - It is no taller than the top-bar controls, so the bar doesn't grow.
- **A visitor's "off"** is kept per season as a short list in localStorage (the old single value is still read). So turning off Christmas doesn't hide the launch.
- **Confetti** comes in rectangles, streamers and stars (about 60/25/15%):
  - The stars are black or gold only, as on the flag.
  - The burst's timing uses each piece's longest side, so the 4.5 s guarantee holds for streamers too.

### Admin page

- **A summary** of both themes' status, with the note "If both are live at the same time, visitors see the website launch."
- **Accessible tabs** ("Christmas", "Website launch"; arrow keys; `?theme=launch`). Each tab has:
  - its own switch;
  - its dates, with its own fill button;
  - only its own effects (the launch's greeting is labelled "Welcome banner");
  - its own preview (the launch's with the label, the bunting and a replayable burst);
  - its own Save and "Unsaved" marker.
- **Removed:** the theme select, the theme-switch logic and the top-bar choice.

### Not done yet

- The Akan wording of the launch's button, tooltips and label (`seasonal.launch.*`) isn't in `ak.json`, so Akan pages show English.
- Migration `0024` hasn't yet run against a real database; deploying to staging runs it.
