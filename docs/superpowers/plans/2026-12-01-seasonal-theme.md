# Seasonal Theme Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let admins schedule festive decorations on the public site — Christmas first: falling snow, string lights along the top bar and a one-line greeting — with an on/off switch and start/end dates at `/admin/seasonal-theme`. Visitors can turn the moving decorations off, and nothing breaks caching, the CSP, WCAG 2.1 AA or page speed.

**Architecture:**
- One settings row (`seasonal_theme`) is edited through `/api/admin/seasonal-theme`.
- The public site reads `GET /api/seasonal-theme` in the browser after load, the way pop-ups are read, because public pages are page-cached.
- `useSeasonalTheme()` holds the state and decides what each visitor gets: reduced motion, Data Saver, high contrast, forced colours and the visitor's own choice.
- The snow is a lazily loaded canvas in the default layout. The lights, greeting and button live in the header's top bar.
- The schedule rule and the season helpers are pure functions in `utils/seasonalTheme.ts`, shared by the server and the browser.

**Tech Stack:** Nuxt 3, Vue 3 `<script setup lang="ts">`, Nitro, Drizzle ORM (MySQL), Zod 4, VueUse 12 (`useRafFn`, `usePreferredReducedMotion`, `useMediaQuery`, `useNow`, `useDocumentVisibility`, `useResizeObserver`), Tailwind, `@nuxtjs/i18n`, Vitest + happy-dom, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-01-seasonal-theme-design.md`

---

## Key facts (verified against the codebase)

- **Running commands.** Run every command from `ghana-audit-service/`. Use `npx vitest run <file>` for a single test file, and `npm run test:run` for the whole suite.
- **Nuxt auto-imports in tests.** Vitest runs plain happy-dom, not the Nuxt test environment, so components and composables get their Nuxt auto-imports from `vi.stubGlobal(...)` (see `tests/unit/components/common/SiteAnnouncement.test.ts`). `$fetch` is already a `vi.fn()` from `tests/setup.ts`, and `import.meta.client` is `true` in tests.
- **Server handler tests** run the real handler on the real Drizzle builder, with `drizzle-orm/mysql-proxy` standing in for MySQL:
  - Rows come back as arrays in column order.
  - `datetime` values are strings such as `'2026-12-01 09:00:00'`, booleans are `1`/`0`, and JSON columns arrive already parsed.
  - h3 helpers are stubbed globals.
  - The audit logger is mocked with `importOriginal`, which keeps the real `createChangesObject`.
  - See `tests/unit/server/api/admin/departments/auditedEntities.test.ts` and `tests/unit/server/api/admin/offices/list.test.ts`.
- **Validation errors** are `createError({ statusCode: 400, statusMessage: 'Validation Error', data: { errors } })`. Admin pages read the field errors from `error.data?.data?.errors || error.data?.errors`.
- **`useAdminApi()`** resolves endpoints relative to `/api/admin/`, for example `get('the-service')`.
- **`useUnsavedChanges(fn)`** returns `{ hasChanges, markSaved, markClean }` and registers the route-leave guard itself.
- **Admin form controls** — `AdminFormAdminSwitch` (`modelValue`, `label`, `description`, `id`, `disabled`), `AdminFormAdminInput`, `AdminFormAdminSelect` (`options: { value, label }[]`) and `UiDateTimePicker` (`mode="datetime"`, `helpText`, `error`) — all take `label`, `error` and `disabled`.
- **Locale prefixes.** `splitLocalePrefix(path)` in `utils/languageCatalog.ts` splits off a catalogue language prefix (`/ak/x` → `{ code: 'ak', rest: '/x' }`).
- **Migrator image.** The `migrator` stage of the `Dockerfile` copies `server/database/schema/` but not `utils/seasonalTheme.ts`, so the schema file may only use `import type` from `utils/`.
- **Admin permission guards:**
  - `tests/unit/utils/modules.test.ts` fails if a folder under `server/api/admin/` is missing from `PATH_MODULE_MAP`.
  - `tests/unit/composables/adminPageModules.test.ts` covers `ADMIN_PAGE_MODULES` in `composables/useAdminAuth.ts`.
- **CitizensEye anonymity.** `ANONYMIZED_IP_ROUTE_PREFIXES` lives in `server/utils/analytics/fingerprint.ts`. That file imports only `node:crypto` and `utils/languageCatalog.ts`, so unit tests can import it.
- **Top-bar sizes.** The top bar's existing controls are 24–32 px tall. The `touch-target-area` class gives a 44 px hit area without changing layout.
- **Next migration** is `0023` (the last is `0022_department_audited_entities`).
- **Installed library details:** VueUse 12.8.2's `useRafFn` takes `fpsLimit`, and the bundled icon set has `heroicons:sparkles`.

## File Map

| File | Action | Responsibility |
|------|--------|----------------|
| `ghana-audit-service/utils/seasonalTheme.ts` | Create | Presets, types, defaults, status, season dates/key, greeting fallback, excluded pages |
| `ghana-audit-service/tests/unit/utils/seasonalTheme.test.ts` | Create | Tests for the above |
| `ghana-audit-service/utils/snowfall.ts` | Create | Flake count and movement (no canvas) |
| `ghana-audit-service/tests/unit/utils/snowfall.test.ts` | Create | Tests for the above |
| `ghana-audit-service/server/database/schema/seasonal-theme.ts` | Create | `seasonal_theme` table |
| `ghana-audit-service/server/database/schema/index.ts` | Modify | Export the table |
| `ghana-audit-service/server/database/migrations/0023_seasonal_theme.sql` (+ `meta/`) | Create | Generated migration |
| `ghana-audit-service/server/utils/validation.ts` | Modify | `seasonalThemeSchema`; shared `optionalLinkSchema` |
| `ghana-audit-service/tests/unit/server/utils/seasonalThemeSchema.test.ts` | Create | Validation tests |
| `ghana-audit-service/types/index.ts`, `types/admin.ts` | Modify | `PublicSeasonalTheme`, `SeasonalThemeResponse`, `AdminSeasonalTheme` |
| `ghana-audit-service/server/utils/seasonalThemeStore.ts` | Create | Load / upsert row 1 |
| `ghana-audit-service/server/utils/transformSeasonalTheme.ts` | Create | Public and admin DTOs |
| `ghana-audit-service/tests/unit/server/utils/seasonalThemeStore.test.ts` | Create | Store tests |
| `ghana-audit-service/tests/unit/server/utils/transformSeasonalTheme.test.ts` | Create | Transform tests |
| `ghana-audit-service/server/api/seasonal-theme.get.ts` | Create | Public read |
| `ghana-audit-service/tests/unit/server/api/seasonal-theme.test.ts` | Create | Public handler tests |
| `ghana-audit-service/nuxt.config.ts` | Modify | 30 s route cache for `/api/seasonal-theme` |
| `ghana-audit-service/server/api/admin/seasonal-theme/index.ts` | Create | Admin GET/PUT |
| `ghana-audit-service/tests/unit/server/api/admin/seasonal-theme.test.ts` | Create | Admin handler tests |
| `ghana-audit-service/server/utils/modules.ts` + `tests/unit/utils/modules.test.ts` | Modify | `content` module gate |
| `ghana-audit-service/composables/useSeasonalTheme.ts` | Create | State, loading, visitor rules |
| `ghana-audit-service/tests/unit/composables/useSeasonalTheme.test.ts` | Create | Composable tests |
| `ghana-audit-service/components/seasonal/{Snowfall,Lights,Greeting,EffectsToggle,Effects}.vue` | Create | The decorations |
| `ghana-audit-service/tests/unit/components/seasonal/*.test.ts` | Create | Component tests |
| `ghana-audit-service/layouts/default.vue` | Modify | Mount `<SeasonalEffects />` |
| `ghana-audit-service/components/common/AppHeader.vue` | Modify | Top-bar slot + lights |
| `ghana-audit-service/tailwind.config.ts` | Modify | `zIndex.seasonal` |
| `ghana-audit-service/i18n/locales/en.json`, `ak.json` | Modify | `seasonal.*` |
| `ghana-audit-service/pages/admin/seasonal-theme/index.vue` | Create | Admin page |
| `ghana-audit-service/components/admin/layout/AdminSidebar.vue` | Modify | Link + `sparkles` icon |
| `ghana-audit-service/composables/useAdminAuth.ts` + `tests/unit/composables/adminPageModules.test.ts` | Modify | Page gate |
| `ghana-audit-service/tests/e2e/seasonal-theme.spec.ts` | Create | End-to-end |
| `ghana-audit-service/pages/accessibility.vue` | Modify | Statement line |
| `CLAUDE.md`, `ghana-audit-service/CLAUDE.md` | Modify | Feature notes |

---

## Task 1: Branch

- [ ] **Step 1: Create the feature branch** (skip this if you were given a session branch to work on)

```bash
git checkout -b feature/seasonal-theme
cd ghana-audit-service
```

- [ ] **Step 2: Install dependencies** (this also installs the pre-commit hook)

```bash
npm ci
```

---

## Task 2: Shared rules — `utils/seasonalTheme.ts`

**Files:**
- Create: `ghana-audit-service/tests/unit/utils/seasonalTheme.test.ts`
- Create: `ghana-audit-service/utils/seasonalTheme.ts`

- [ ] **Step 1: Write the failing tests**

```typescript
import { describe, it, expect } from 'vitest'
import {
  DEFAULT_SEASONAL_GREETING,
  defaultSeasonalThemeSettings,
  normalizeSeasonalEffects,
  seasonDates,
  seasonKey,
  seasonalGreetingText,
  seasonalThemeExcluded,
  seasonalThemeStatus
} from '../../../utils/seasonalTheme'
import { ANONYMIZED_IP_ROUTE_PREFIXES } from '../../../server/utils/analytics/fingerprint'

const now = new Date('2026-12-20T12:00:00.000Z')

describe('seasonalThemeStatus', () => {
  it('is off when switched off, whatever the dates say', () => {
    expect(
      seasonalThemeStatus(
        { isEnabled: false, startsAt: '2026-12-15T00:00:00.000Z', endsAt: '2027-01-07T00:00:00.000Z' },
        now
      )
    ).toBe('off')
  })

  it('is live when switched on with no dates', () => {
    expect(seasonalThemeStatus({ isEnabled: true, startsAt: null, endsAt: null }, now)).toBe('live')
  })

  it('is scheduled before the start and live from the start instant', () => {
    expect(
      seasonalThemeStatus({ isEnabled: true, startsAt: '2026-12-20T12:00:01.000Z', endsAt: null }, now)
    ).toBe('scheduled')
    expect(
      seasonalThemeStatus({ isEnabled: true, startsAt: '2026-12-20T12:00:00.000Z', endsAt: null }, now)
    ).toBe('live')
  })

  it('is ended from the end instant', () => {
    expect(
      seasonalThemeStatus({ isEnabled: true, startsAt: null, endsAt: '2026-12-20T12:00:00.000Z' }, now)
    ).toBe('ended')
  })
})

describe('seasonDates', () => {
  it('gives this Christmas season in December: 15 December up to 7 January', () => {
    expect(seasonDates('christmas', new Date('2026-12-01T09:00:00.000Z'))).toEqual({
      startsAt: '2026-12-15T00:00:00.000Z',
      endsAt: '2027-01-07T00:00:00.000Z'
    })
  })

  it('still gives the current season on 6 January', () => {
    expect(seasonDates('christmas', new Date('2027-01-06T23:59:00.000Z')).startsAt).toBe(
      '2026-12-15T00:00:00.000Z'
    )
  })

  it('moves on to the next season once this one has ended', () => {
    expect(seasonDates('christmas', new Date('2027-01-07T00:00:00.000Z')).startsAt).toBe(
      '2027-12-15T00:00:00.000Z'
    )
  })
})

describe('seasonKey', () => {
  it('is named after the year the season starts', () => {
    expect(seasonKey('christmas', '2026-12-15T00:00:00.000Z', now)).toBe('christmas-2026')
  })

  it('keeps New Year in the season that started in December', () => {
    expect(seasonKey('christmas', null, new Date('2027-01-03T10:00:00.000Z'))).toBe('christmas-2026')
  })
})

describe('seasonalGreetingText', () => {
  const greeting = { en: "Season's Greetings", ak: 'Akan greeting' }

  it('uses the Akan text on Akan pages', () => {
    expect(seasonalGreetingText(greeting, 'ak')).toBe('Akan greeting')
  })

  it('falls back to English without Akan text, and for every other language', () => {
    expect(seasonalGreetingText({ ...greeting, ak: null }, 'ak')).toBe("Season's Greetings")
    expect(seasonalGreetingText(greeting, 'ee')).toBe("Season's Greetings")
    expect(seasonalGreetingText(greeting, 'en')).toBe("Season's Greetings")
  })
})

describe('normalizeSeasonalEffects', () => {
  const off = {
    snow: { enabled: false, pages: 'home' },
    lights: { enabled: false },
    greeting: { enabled: false }
  }

  it('reads anything missing or malformed as off', () => {
    expect(normalizeSeasonalEffects(null)).toEqual(off)
    expect(normalizeSeasonalEffects('snow')).toEqual(off)
    expect(normalizeSeasonalEffects({ lights: { enabled: 'yes' } })).toEqual(off)
  })

  it('keeps valid values; an unknown snow setting means the home page', () => {
    expect(
      normalizeSeasonalEffects({ snow: { enabled: true, pages: 'all' }, lights: { enabled: true } })
    ).toEqual({
      snow: { enabled: true, pages: 'all' },
      lights: { enabled: true },
      greeting: { enabled: false }
    })
    expect(normalizeSeasonalEffects({ snow: { enabled: true, pages: 'everywhere' } }).snow.pages).toBe(
      'home'
    )
  })
})

describe('seasonalThemeExcluded', () => {
  it('leaves out CitizensEye, in any language', () => {
    expect(seasonalThemeExcluded('/citizenseye')).toBe(true)
    expect(seasonalThemeExcluded('/citizenseye/privacy')).toBe(true)
    expect(seasonalThemeExcluded('/ak/citizenseye')).toBe(true)
  })

  it('keeps every other page', () => {
    expect(seasonalThemeExcluded('/')).toBe(false)
    expect(seasonalThemeExcluded('/ak')).toBe(false)
    expect(seasonalThemeExcluded('/reports')).toBe(false)
    expect(seasonalThemeExcluded('/citizenseyes')).toBe(false)
  })

  // From those pages the theme request would be logged against the visitor's IP.
  it('covers every page whose visitors are promised IP anonymity', () => {
    const pages = ANONYMIZED_IP_ROUTE_PREFIXES.filter((prefix) => !prefix.startsWith('/api/'))
    expect(pages.length).toBeGreaterThan(0)
    for (const page of pages) expect(seasonalThemeExcluded(page)).toBe(true)
  })
})

describe('defaultSeasonalThemeSettings', () => {
  it("starts switched off, with this season's dates and every effect on", () => {
    expect(defaultSeasonalThemeSettings(new Date('2026-12-01T00:00:00.000Z'))).toEqual({
      isEnabled: false,
      theme: 'christmas',
      startsAt: '2026-12-15T00:00:00.000Z',
      endsAt: '2027-01-07T00:00:00.000Z',
      effects: {
        snow: { enabled: true, pages: 'home' },
        lights: { enabled: true },
        greeting: { enabled: true }
      },
      greetingEn: DEFAULT_SEASONAL_GREETING,
      greetingAk: null,
      greetingLinkUrl: null
    })
  })
})
```

- [ ] **Step 2: Run them — expect failure** (the module doesn't exist yet)

Run: `npx vitest run tests/unit/utils/seasonalTheme.test.ts`
Expected: FAIL — cannot resolve `../../../utils/seasonalTheme`.

- [ ] **Step 3: Implement `utils/seasonalTheme.ts`**

```typescript
/**
 * Seasonal theme — festive decorations on the public site for a set period,
 * managed at /admin/seasonal-theme (table `seasonal_theme`). Shared by the
 * server (validation, the public API) and the browser (the decorations and the
 * admin form), so both read the schedule the same way.
 *
 * A theme is a preset here; Christmas is the only one for now. Adding one is a
 * code change (a key, a preset, any new effect), not a migration: `theme` is a
 * varchar and `effects` is JSON.
 */
import { getPopupStatus } from './popupStatus'
import { splitLocalePrefix } from './languageCatalog'

/** The settings row — there is only ever one. */
export const SEASONAL_THEME_ID = 1

export const SEASONAL_THEME_KEYS = ['christmas'] as const
export type SeasonalThemeKey = (typeof SEASONAL_THEME_KEYS)[number]

/** A day of the year, GMT. `month` is 1–12. */
interface MonthDay {
  month: number
  day: number
}

export interface SeasonalThemePreset {
  label: string
  /** The usual dates, for the admin's one-click fill. The end is exclusive. */
  season: { start: MonthDay; end: MonthDay }
}

export const SEASONAL_THEMES: Record<SeasonalThemeKey, SeasonalThemePreset> = {
  // 15 December up to (not including) 7 January: all of 6 January is in.
  christmas: { label: 'Christmas', season: { start: { month: 12, day: 15 }, end: { month: 1, day: 7 } } }
}

export function isSeasonalThemeKey(value: unknown): value is SeasonalThemeKey {
  return typeof value === 'string' && (SEASONAL_THEME_KEYS as readonly string[]).includes(value)
}

export const SNOW_PAGES = ['home', 'all'] as const
export type SnowPages = (typeof SNOW_PAGES)[number]

export interface SeasonalEffects {
  snow: { enabled: boolean; pages: SnowPages }
  lights: { enabled: boolean }
  greeting: { enabled: boolean }
}

/** Longest greeting accepted: it has to fit on one line of the top bar. */
export const SEASONAL_GREETING_MAX_LENGTH = 80

export const DEFAULT_SEASONAL_GREETING = "Season's Greetings from the Ghana Audit Service"

/** The settings as the admin edits them. Dates are ISO 8601 (GMT); null = no bound. */
export interface SeasonalThemeSettings {
  isEnabled: boolean
  theme: SeasonalThemeKey
  startsAt: string | null
  endsAt: string | null
  effects: SeasonalEffects
  greetingEn: string | null
  greetingAk: string | null
  greetingLinkUrl: string | null
}

export type SeasonalThemeStatus = 'off' | 'scheduled' | 'live' | 'ended'

/**
 * Where the theme is in its schedule. The pop-ups' rule, on purpose (start
 * inclusive, end exclusive, a missing bound open-ended), so the two can never
 * read a schedule differently.
 */
export function seasonalThemeStatus(
  settings: { isEnabled: boolean; startsAt?: string | Date | null; endsAt?: string | Date | null },
  now: Date = new Date()
): SeasonalThemeStatus {
  const status = getPopupStatus(
    { isActive: settings.isEnabled, startsAt: settings.startsAt, endsAt: settings.endsAt },
    now
  )
  return status === 'inactive' ? 'off' : status
}

function utcDate(year: number, { month, day }: MonthDay): Date {
  return new Date(Date.UTC(year, month - 1, day))
}

/**
 * The preset's usual dates for the season `now` falls in — or the next one,
 * once this one has ended. On 1 December 2026: 15 Dec 2026 – 7 Jan 2027.
 */
export function seasonDates(
  theme: SeasonalThemeKey,
  now: Date = new Date()
): { startsAt: string; endsAt: string } {
  const { start, end } = SEASONAL_THEMES[theme].season
  const spansNewYear = end.month < start.month || (end.month === start.month && end.day <= start.day)
  const year = now.getUTCFullYear()
  const endsThisYear = now < utcDate(year, end)
  const startYear = spansNewYear ? (endsThisYear ? year - 1 : year) : endsThisYear ? year : year + 1
  return {
    startsAt: utcDate(startYear, start).toISOString(),
    endsAt: utcDate(spansNewYear ? startYear + 1 : startYear, end).toISOString()
  }
}

/**
 * Names one season, e.g. "christmas-2026" — the year it starts. A visitor's
 * "turn off" choice is kept per season, so it holds through New Year and
 * resets next time.
 */
export function seasonKey(
  theme: SeasonalThemeKey,
  startsAt: string | Date | null,
  now: Date = new Date()
): string {
  const start = startsAt ? new Date(startsAt) : new Date(seasonDates(theme, now).startsAt)
  return `${theme}-${start.getUTCFullYear()}`
}

/** Akan on Akan pages when there is Akan text; English otherwise, and for every other language. */
export function seasonalGreetingText(
  greeting: { en: string; ak?: string | null },
  locale: string
): string {
  return locale === 'ak' && greeting.ak ? greeting.ak : greeting.en
}

/** Stored effects, made safe to use: anything missing or malformed reads as off. */
export function normalizeSeasonalEffects(value: unknown): SeasonalEffects {
  const stored = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>
  const isOn = (part: unknown) =>
    typeof part === 'object' && part !== null && (part as { enabled?: unknown }).enabled === true
  const snow = stored.snow as { pages?: unknown } | undefined
  return {
    snow: { enabled: isOn(stored.snow), pages: snow?.pages === 'all' ? 'all' : 'home' },
    lights: { enabled: isOn(stored.lights) },
    greeting: { enabled: isOn(stored.greeting) }
  }
}

export function defaultSeasonalEffects(): SeasonalEffects {
  return {
    snow: { enabled: true, pages: 'home' },
    lights: { enabled: true },
    greeting: { enabled: true }
  }
}

/** What the admin form starts from, until the first save. */
export function defaultSeasonalThemeSettings(now: Date = new Date()): SeasonalThemeSettings {
  return {
    isEnabled: false,
    theme: 'christmas',
    ...seasonDates('christmas', now),
    effects: defaultSeasonalEffects(),
    greetingEn: DEFAULT_SEASONAL_GREETING,
    greetingAk: null,
    greetingLinkUrl: null
  }
}

/**
 * Pages that never show — or ask for — the theme. CitizensEye promises its
 * visitors anonymity, and the theme request would be logged against their IP
 * under its own route. Keep in step with ANONYMIZED_IP_ROUTE_PREFIXES in
 * server/utils/analytics/fingerprint.ts (a unit test checks).
 */
export const SEASONAL_THEME_EXCLUDED_PATHS = ['/citizenseye']

export function seasonalThemeExcluded(path: string): boolean {
  const { rest } = splitLocalePrefix(path.split(/[?#]/)[0])
  return SEASONAL_THEME_EXCLUDED_PATHS.some((prefix) => rest === prefix || rest.startsWith(`${prefix}/`))
}
```

- [ ] **Step 4: Run the tests — expect them to pass**

Run: `npx vitest run tests/unit/utils/seasonalTheme.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add utils/seasonalTheme.ts tests/unit/utils/seasonalTheme.test.ts
git commit -m "feat(seasonal): add shared seasonal theme rules"
```

---

## Task 3: Snow engine — `utils/snowfall.ts`

**Files:**
- Create: `ghana-audit-service/tests/unit/utils/snowfall.test.ts`
- Create: `ghana-audit-service/utils/snowfall.ts`

- [ ] **Step 1: Write the failing tests**

```typescript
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
```

- [ ] **Step 2: Run them — expect failure**

Run: `npx vitest run tests/unit/utils/snowfall.test.ts`
Expected: FAIL — cannot resolve `../../../utils/snowfall`.

- [ ] **Step 3: Implement `utils/snowfall.ts`**

```typescript
/**
 * Falling snow for the seasonal theme (components/seasonal/Snowfall.vue): how
 * many flakes there are and how they move, kept apart from the canvas so it
 * can be tested.
 */
export interface Flake {
  x: number
  y: number
  /** px */
  radius: number
  /** px per second, downwards */
  speed: number
  /** Widest side-to-side sway, px per second */
  drift: number
  /** Where the flake is in its sway, radians */
  phase: number
  opacity: number
}

/** Screen area (px²) per flake. */
const AREA_PER_FLAKE = 16_000
export const MIN_FLAKES = 10
export const MAX_FLAKES = 70
/** Phones and low-core devices. */
export const MAX_FLAKES_LOW_POWER = 30
/** Longest stretch moved at once, so a tab coming back doesn't make the snow jump. */
export const MAX_STEP_SECONDS = 0.1

export function flakeCount(width: number, height: number, lowPower: boolean): number {
  const wanted = Math.round((width * height) / AREA_PER_FLAKE)
  return Math.max(MIN_FLAKES, Math.min(lowPower ? MAX_FLAKES_LOW_POWER : MAX_FLAKES, wanted))
}

/** A new flake somewhere on screen, or just above the top edge (`fromTop`). */
export function createFlake(
  width: number,
  height: number,
  random: () => number = Math.random,
  fromTop = false
): Flake {
  const radius = 1 + random() * 2.5 // 1–3.5 px
  return {
    x: random() * width,
    y: fromTop ? -radius - random() * 20 : random() * height,
    radius,
    speed: 20 + (radius - 1) * 14 + random() * 15, // 20–70 px/s, bigger falls faster
    drift: 6 + random() * 12,
    phase: random() * Math.PI * 2,
    opacity: 0.55 + random() * 0.4 // 0.55–0.95
  }
}

/** Move every flake on by `seconds`. A flake that leaves the bottom starts again above the top. */
export function stepFlakes(
  flakes: Flake[],
  seconds: number,
  width: number,
  height: number,
  random: () => number = Math.random
): void {
  const dt = Math.min(Math.max(seconds, 0), MAX_STEP_SECONDS)
  for (let i = 0; i < flakes.length; i++) {
    const flake = flakes[i]
    flake.phase += dt * 0.8
    flake.y += flake.speed * dt
    flake.x += Math.sin(flake.phase) * flake.drift * dt
    if (flake.x < -flake.radius) flake.x += width + flake.radius * 2
    else if (flake.x > width + flake.radius) flake.x -= width + flake.radius * 2
    if (flake.y - flake.radius > height) flakes[i] = createFlake(width, height, random, true)
  }
}
```

- [ ] **Step 4: Run the tests — expect them to pass**

Run: `npx vitest run tests/unit/utils/snowfall.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add utils/snowfall.ts tests/unit/utils/snowfall.test.ts
git commit -m "feat(seasonal): add snowfall engine"
```

---

## Task 4: Table and migration

**Files:**
- Create: `ghana-audit-service/server/database/schema/seasonal-theme.ts`
- Modify: `ghana-audit-service/server/database/schema/index.ts`
- Create (generated): `server/database/migrations/0023_seasonal_theme.sql`, `meta/0023_snapshot.json`, `meta/_journal.json` entry

- [ ] **Step 1: Write the schema**

```typescript
import { mysqlTable, int, varchar, datetime, json, boolean } from 'drizzle-orm/mysql-core'
import { sql } from 'drizzle-orm'
import { users } from './users'
// Type-only, so it disappears at runtime: the migrator image copies schema/ but
// not utils/seasonalTheme.ts (see the Dockerfile's migrator stage).
import type { SeasonalEffects } from '../../../utils/seasonalTheme'

/**
 * Seasonal theme — festive decorations on the public site (Christmas for now).
 * Singleton (id = 1), managed at /admin/seasonal-theme, read by the public site
 * through /api/seasonal-theme. No row means off: it is written on the first
 * save, and nothing is seeded.
 *
 * Live when `is_enabled` and now is within [starts_at, ends_at) — GMT, a null
 * bound open-ended (utils/seasonalTheme.ts). `theme` is a key of
 * SEASONAL_THEMES and `effects` is JSON, so a new theme needs no migration.
 */
export const seasonalTheme = mysqlTable('seasonal_theme', {
  id: int('id').primaryKey(),
  isEnabled: boolean('is_enabled').notNull().default(false),
  theme: varchar('theme', { length: 40 }).notNull().default('christmas'),
  startsAt: datetime('starts_at'),
  endsAt: datetime('ends_at'),
  effects: json('effects').$type<SeasonalEffects>().notNull(),
  // At most SEASONAL_GREETING_MAX_LENGTH (80) characters are accepted.
  greetingEn: varchar('greeting_en', { length: 120 }),
  greetingAk: varchar('greeting_ak', { length: 120 }),
  greetingLinkUrl: varchar('greeting_link_url', { length: 500 }),
  updatedBy: int('updated_by').references(() => users.id, { onDelete: 'set null' }),
  updatedAt: datetime('updated_at')
    .notNull()
    .default(sql`CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP`)
})

// Type exports
export type SeasonalThemeRow = typeof seasonalTheme.$inferSelect
export type NewSeasonalThemeRow = typeof seasonalTheme.$inferInsert
```

- [ ] **Step 2: Export it from `schema/index.ts`** — add after the `page-content` export:

```typescript
// Seasonal theme (festive decorations on the public site; singleton)
export * from './seasonal-theme'
```

- [ ] **Step 3: Generate the migration**

Run: `npm run db:generate -- --name seasonal_theme`
Expected: `server/database/migrations/0023_seasonal_theme.sql`, `meta/0023_snapshot.json` and a journal entry `0023_seasonal_theme`. The SQL should read:

```sql
CREATE TABLE `seasonal_theme` (
	`id` int NOT NULL,
	`is_enabled` boolean NOT NULL DEFAULT false,
	`theme` varchar(40) NOT NULL DEFAULT 'christmas',
	`starts_at` datetime,
	`ends_at` datetime,
	`effects` json NOT NULL,
	`greeting_en` varchar(120),
	`greeting_ak` varchar(120),
	`greeting_link_url` varchar(500),
	`updated_by` int,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `seasonal_theme_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `seasonal_theme` ADD CONSTRAINT `seasonal_theme_updated_by_users_id_fk` FOREIGN KEY (`updated_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;
```

If drizzle-kit wants to change any other table, stop: the snapshots are out of step, and that needs fixing before going on.

- [ ] **Step 4: Apply it locally** (needs MySQL: `docker compose up mysql -d` from the repo root)

Run: `npm run db:apply`
Expected: the migration applies; `SHOW CREATE TABLE seasonal_theme` matches the SQL above.

- [ ] **Step 5: Typecheck and commit**

```bash
npm run typecheck
git add server/database/schema/seasonal-theme.ts server/database/schema/index.ts server/database/migrations
git commit -m "feat(seasonal): add seasonal_theme table"
```

---

## Task 5: Validation

**Files:**
- Modify: `ghana-audit-service/server/utils/validation.ts`
- Create: `ghana-audit-service/tests/unit/server/utils/seasonalThemeSchema.test.ts`

- [ ] **Step 1: Write the failing tests**

```typescript
import { describe, it, expect } from 'vitest'
import { seasonalThemeSchema } from '../../../../server/utils/validation'

const valid = {
  isEnabled: true,
  theme: 'christmas',
  startsAt: '2026-12-15T00:00:00.000Z',
  endsAt: '2027-01-07T00:00:00.000Z',
  effects: {
    snow: { enabled: true, pages: 'home' },
    lights: { enabled: true },
    greeting: { enabled: true }
  },
  greetingEn: "Season's Greetings from the Ghana Audit Service",
  greetingAk: '',
  greetingLinkUrl: ''
}

/** The fields a body is refused for, as dotted paths. */
function problems(body: unknown): string[] {
  const result = seasonalThemeSchema.safeParse(body)
  return result.success ? [] : result.error.issues.map((issue) => issue.path.join('.'))
}

describe('seasonalThemeSchema', () => {
  it('accepts a Christmas set-up and stores empty optional fields as null', () => {
    const parsed = seasonalThemeSchema.parse(valid)
    expect(parsed.greetingAk).toBeNull()
    expect(parsed.greetingLinkUrl).toBeNull()
  })

  it('refuses an end that is not after the start', () => {
    expect(problems({ ...valid, endsAt: valid.startsAt })).toContain('endsAt')
  })

  it('needs the English greeting while the greeting is on, not while it is off', () => {
    expect(problems({ ...valid, greetingEn: '   ' })).toContain('greetingEn')
    const greetingOff = { ...valid.effects, greeting: { enabled: false } }
    expect(problems({ ...valid, greetingEn: '', effects: greetingOff })).toEqual([])
  })

  it('keeps each greeting to one line of the top bar (80 characters)', () => {
    expect(problems({ ...valid, greetingEn: 'x'.repeat(80) })).toEqual([])
    expect(problems({ ...valid, greetingEn: 'x'.repeat(81) })).toContain('greetingEn')
    expect(problems({ ...valid, greetingAk: 'x'.repeat(81) })).toContain('greetingAk')
  })

  it('needs at least one effect while switched on, but not while off', () => {
    const none = {
      snow: { enabled: false, pages: 'home' },
      lights: { enabled: false },
      greeting: { enabled: false }
    }
    expect(problems({ ...valid, effects: none })).toContain('effects')
    expect(problems({ ...valid, isEnabled: false, effects: none })).toEqual([])
  })

  it('takes a path on this site or an http(s) address as the link, nothing else', () => {
    expect(problems({ ...valid, greetingLinkUrl: '/media/news/christmas-message' })).toEqual([])
    expect(problems({ ...valid, greetingLinkUrl: 'https://www.audit.gov.gh/x' })).toEqual([])
    expect(problems({ ...valid, greetingLinkUrl: 'javascript:alert(1)' })).toContain(
      'greetingLinkUrl'
    )
    expect(problems({ ...valid, greetingLinkUrl: '//elsewhere.example' })).toContain(
      'greetingLinkUrl'
    )
  })

  it('refuses themes and snow settings this build does not know', () => {
    expect(problems({ ...valid, theme: 'halloween' })).toContain('theme')
    const everywhere = { ...valid.effects, snow: { enabled: true, pages: 'everywhere' } }
    expect(problems({ ...valid, effects: everywhere })).toContain('effects.snow.pages')
  })
})
```

- [ ] **Step 2: Run them — expect failure**

Run: `npx vitest run tests/unit/server/utils/seasonalThemeSchema.test.ts`
Expected: FAIL — `seasonalThemeSchema` is not exported.

- [ ] **Step 3: Extract the pop-ups' link rule** so both schemas share it. In `server/utils/validation.ts`, define this just above `popupSchema`:

```typescript
/** An optional link: a path on this site ("/reports") or a full http(s) URL; empty means none. */
const optionalLinkSchema = z.preprocess(
  (val) => (typeof val === 'string' && val.trim() === '' ? null : val),
  z
    .string()
    .trim()
    .max(500)
    .refine(
      (val) => isSafeUrl(val, { allowHttp: true }),
      'Must be a path on this site (e.g. /reports) or a full http(s) URL'
    )
    .optional()
    .nullable()
)
```

Then replace the inline `linkUrl: z.preprocess(...)` in `popupSchema` with `linkUrl: optionalLinkSchema,`.

- [ ] **Step 4: Add the seasonal theme schema** after `popupSchema`. Add the import to the top of the file:

```typescript
import {
  SEASONAL_GREETING_MAX_LENGTH,
  SEASONAL_THEME_KEYS,
  SNOW_PAGES
} from '../../utils/seasonalTheme'
```

```typescript
// Seasonal theme (/admin/seasonal-theme)
const seasonalGreetingSchema = z.preprocess(
  (val) => (typeof val === 'string' && val.trim() === '' ? null : val),
  z
    .string()
    .trim()
    .max(SEASONAL_GREETING_MAX_LENGTH, `Use at most ${SEASONAL_GREETING_MAX_LENGTH} characters`)
    .optional()
    .nullable()
)

export const seasonalThemeSchema = z
  .object({
    isEnabled: z.boolean(),
    theme: z.enum(SEASONAL_THEME_KEYS),
    startsAt: popupDateSchema,
    endsAt: popupDateSchema,
    effects: z.object({
      snow: z.object({ enabled: z.boolean(), pages: z.enum(SNOW_PAGES) }),
      lights: z.object({ enabled: z.boolean() }),
      greeting: z.object({ enabled: z.boolean() })
    }),
    greetingEn: seasonalGreetingSchema,
    greetingAk: seasonalGreetingSchema,
    greetingLinkUrl: optionalLinkSchema
  })
  .refine(
    (val) => !val.startsAt || !val.endsAt || Date.parse(val.endsAt) > Date.parse(val.startsAt),
    { path: ['endsAt'], message: 'End must be after the start' }
  )
  .refine((val) => !val.effects.greeting.enabled || Boolean(val.greetingEn), {
    path: ['greetingEn'],
    message: 'Enter the greeting, or switch the greeting off'
  })
  .refine(
    (val) =>
      !val.isEnabled ||
      val.effects.snow.enabled ||
      val.effects.lights.enabled ||
      val.effects.greeting.enabled,
    { path: ['effects'], message: 'Choose at least one effect, or switch the theme off' }
  )
```

Add the input type with the others at the end of the file:

```typescript
export type SeasonalThemeInput = z.infer<typeof seasonalThemeSchema>
```

- [ ] **Step 5: Run the new tests and the pop-up tests — expect both to pass**

Run: `npx vitest run tests/unit/server/utils/seasonalThemeSchema.test.ts tests/unit/server/utils/popup.test.ts`
Expected: PASS. The pop-up tests prove the extracted link rule behaves as before.

- [ ] **Step 6: Commit**

```bash
git add server/utils/validation.ts tests/unit/server/utils/seasonalThemeSchema.test.ts
git commit -m "feat(seasonal): validate seasonal theme settings"
```

---

## Task 6: Types, store and transforms

**Files:**
- Modify: `ghana-audit-service/types/index.ts`, `ghana-audit-service/types/admin.ts`
- Create: `ghana-audit-service/server/utils/seasonalThemeStore.ts`
- Create: `ghana-audit-service/server/utils/transformSeasonalTheme.ts`
- Create: `ghana-audit-service/tests/unit/server/utils/seasonalThemeStore.test.ts`
- Create: `ghana-audit-service/tests/unit/server/utils/transformSeasonalTheme.test.ts`

- [ ] **Step 1: Add the types**

In `types/index.ts`, add this import at the top of the file:

```typescript
import type { SeasonalThemeKey, SnowPages } from '~/utils/seasonalTheme'
```

Add this block after the pop-up types:

```typescript
// ============================================
// Seasonal theme (festive decorations, /admin/seasonal-theme)
// ============================================

/** The live seasonal theme as the public site gets it (/api/seasonal-theme). */
export interface PublicSeasonalTheme {
  key: SeasonalThemeKey
  /** e.g. "christmas-2026": a visitor's "turn off" choice lasts this season. */
  season: string
  /** When it ends (ISO), so a page left open drops the decorations; null = until switched off. */
  endsAt: string | null
  /** Null when there's no snow. */
  snow: { pages: SnowPages } | null
  lights: boolean
  /** Null when there's no greeting. `ak` is null when no Akan text was entered. */
  greeting: { en: string; ak: string | null; linkUrl: string | null } | null
}

export interface SeasonalThemeResponse {
  theme: PublicSeasonalTheme | null
}
```

In `types/admin.ts`, add this import at the top:

```typescript
import type { SeasonalThemeSettings } from '~/utils/seasonalTheme'
```

Add this next to `AdminPopup`:

```typescript
/** The seasonal theme as the admin panel edits it (/api/admin/seasonal-theme). */
export interface AdminSeasonalTheme {
  /** False until the first save: `settings` are the built-in defaults. */
  isStored: boolean
  /** When it was last saved; null before the first save. */
  updatedAt: string | null
  settings: SeasonalThemeSettings
}
```

- [ ] **Step 2: Write the failing transform tests**

```typescript
import { describe, it, expect } from 'vitest'
import {
  toAdminSeasonalTheme,
  toPublicSeasonalTheme
} from '../../../../server/utils/transformSeasonalTheme'
import type { SeasonalThemeRow } from '../../../../server/database/schema'

const row: SeasonalThemeRow = {
  id: 1,
  isEnabled: true,
  theme: 'christmas',
  startsAt: new Date('2026-12-15T00:00:00.000Z'),
  endsAt: new Date('2027-01-07T00:00:00.000Z'),
  effects: {
    snow: { enabled: true, pages: 'home' },
    lights: { enabled: true },
    greeting: { enabled: true }
  },
  greetingEn: "Season's Greetings",
  greetingAk: null,
  greetingLinkUrl: '/media/news/christmas-message',
  updatedBy: 3,
  updatedAt: new Date('2026-12-10T08:00:00.000Z')
}
const during = new Date('2026-12-20T12:00:00.000Z')

describe('toPublicSeasonalTheme', () => {
  it('gives the public site only what the decorations need', () => {
    expect(toPublicSeasonalTheme(row, during)).toEqual({
      key: 'christmas',
      season: 'christmas-2026',
      endsAt: '2027-01-07T00:00:00.000Z',
      snow: { pages: 'home' },
      lights: true,
      greeting: { en: "Season's Greetings", ak: null, linkUrl: '/media/news/christmas-message' }
    })
  })

  it('is null with no row, when switched off, before the start and from the end', () => {
    expect(toPublicSeasonalTheme(null, during)).toBeNull()
    expect(toPublicSeasonalTheme({ ...row, isEnabled: false }, during)).toBeNull()
    expect(toPublicSeasonalTheme(row, new Date('2026-12-14T23:59:59.000Z'))).toBeNull()
    expect(toPublicSeasonalTheme(row, new Date('2027-01-07T00:00:00.000Z'))).toBeNull()
  })

  it('drops a greeting with no English text, and is null when nothing is left to show', () => {
    expect(toPublicSeasonalTheme({ ...row, greetingEn: '  ' }, during)?.greeting).toBeNull()
    const greetingOnly = {
      snow: { enabled: false, pages: 'home' as const },
      lights: { enabled: false },
      greeting: { enabled: true }
    }
    expect(toPublicSeasonalTheme({ ...row, effects: greetingOnly, greetingEn: null }, during)).toBeNull()
  })

  it('shows nothing for a theme this build does not know', () => {
    expect(toPublicSeasonalTheme({ ...row, theme: 'halloween' }, during)).toBeNull()
  })
})

describe('toAdminSeasonalTheme', () => {
  it('starts from the built-in defaults before the first save', () => {
    const admin = toAdminSeasonalTheme(null, new Date('2026-12-01T00:00:00.000Z'))
    expect(admin.isStored).toBe(false)
    expect(admin.updatedAt).toBeNull()
    expect(admin.settings).toMatchObject({
      isEnabled: false,
      theme: 'christmas',
      startsAt: '2026-12-15T00:00:00.000Z',
      endsAt: '2027-01-07T00:00:00.000Z'
    })
  })

  it('returns what was saved, with dates as ISO strings', () => {
    expect(toAdminSeasonalTheme(row)).toEqual({
      isStored: true,
      updatedAt: '2026-12-10T08:00:00.000Z',
      settings: {
        isEnabled: true,
        theme: 'christmas',
        startsAt: '2026-12-15T00:00:00.000Z',
        endsAt: '2027-01-07T00:00:00.000Z',
        effects: row.effects,
        greetingEn: "Season's Greetings",
        greetingAk: null,
        greetingLinkUrl: '/media/news/christmas-message'
      }
    })
  })
})
```

- [ ] **Step 3: Write the failing store tests**

```typescript
import { describe, it, expect, vi, beforeEach } from 'vitest'

// The real store on the real Drizzle query builder; only the MySQL driver is
// replaced, and every statement it is sent is recorded.
const mocks = vi.hoisted(() => ({
  queries: [] as Array<{ sql: string; params: unknown[] }>
}))

vi.mock('~/server/database', async () => {
  const { drizzle } = await import('drizzle-orm/mysql-proxy')
  const db = drizzle(async (sql, params) => {
    mocks.queries.push({ sql, params })
    return { rows: [] }
  })
  return {
    getDatabase: () => db,
    getPool: vi.fn(),
    schema: await vi.importActual('~/server/database/schema')
  }
})

import { loadSeasonalTheme, saveSeasonalTheme } from '~/server/utils/seasonalThemeStore'

beforeEach(() => {
  mocks.queries = []
})

describe('seasonalThemeStore', () => {
  it('reads the one settings row, and gives null before the first save', async () => {
    expect(await loadSeasonalTheme()).toBeNull()
    expect(mocks.queries[0].sql).toContain('from `seasonal_theme`')
    expect(mocks.queries[0].params).toContain(1)
  })

  it('saves with a single upsert of row 1', async () => {
    await saveSeasonalTheme(
      {
        isEnabled: true,
        theme: 'christmas',
        startsAt: '2026-12-15T00:00:00.000Z',
        endsAt: null,
        effects: {
          snow: { enabled: true, pages: 'home' },
          lights: { enabled: true },
          greeting: { enabled: false }
        },
        greetingEn: null,
        greetingAk: null,
        greetingLinkUrl: null
      },
      7
    )
    expect(mocks.queries).toHaveLength(1)
    const [{ sql, params }] = mocks.queries
    expect(sql).toMatch(/^insert into `seasonal_theme`/)
    expect(sql).toContain('on duplicate key update')
    expect(params[0]).toBe(1)
    expect(params).toContain(7)
  })
})
```

- [ ] **Step 4: Run both test files — expect failure**

Run: `npx vitest run tests/unit/server/utils/transformSeasonalTheme.test.ts tests/unit/server/utils/seasonalThemeStore.test.ts`
Expected: FAIL — the modules don't exist yet.

- [ ] **Step 5: Implement `server/utils/seasonalThemeStore.ts`**

```typescript
/**
 * The seasonal theme's one settings row (`seasonal_theme`, id 1). The public
 * endpoint is cached by its route rule (30 s per pod), so reads come straight
 * from the database.
 */
import { eq } from 'drizzle-orm'
import { getDatabase, schema } from '../database'
import type { SeasonalThemeRow } from '../database/schema'
import { SEASONAL_THEME_ID } from '../../utils/seasonalTheme'
import type { SeasonalThemeInput } from './validation'

/** The settings row, or null before the first save. */
export async function loadSeasonalTheme(): Promise<SeasonalThemeRow | null> {
  const [row] = await getDatabase()
    .select()
    .from(schema.seasonalTheme)
    .where(eq(schema.seasonalTheme.id, SEASONAL_THEME_ID))
    .limit(1)
  return row ?? null
}

/** Write the settings: one upsert of row 1. */
export async function saveSeasonalTheme(input: SeasonalThemeInput, userId: number | null) {
  const values = {
    isEnabled: input.isEnabled,
    theme: input.theme,
    startsAt: input.startsAt ? new Date(input.startsAt) : null,
    endsAt: input.endsAt ? new Date(input.endsAt) : null,
    effects: input.effects,
    greetingEn: input.greetingEn || null,
    greetingAk: input.greetingAk || null,
    greetingLinkUrl: input.greetingLinkUrl || null,
    updatedBy: userId
  }
  await getDatabase()
    .insert(schema.seasonalTheme)
    .values({ id: SEASONAL_THEME_ID, ...values })
    .onDuplicateKeyUpdate({ set: values })
}
```

- [ ] **Step 6: Implement `server/utils/transformSeasonalTheme.ts`**

```typescript
import type { PublicSeasonalTheme } from '~/types'
import type { AdminSeasonalTheme } from '~/types/admin'
import type { SeasonalThemeRow } from '../database/schema'
import {
  defaultSeasonalThemeSettings,
  isSeasonalThemeKey,
  normalizeSeasonalEffects,
  seasonKey,
  seasonalThemeStatus
} from '../../utils/seasonalTheme'

function iso(value: Date | string | null): string | null {
  return value == null ? null : new Date(value).toISOString()
}

/**
 * The theme for the public site: null unless it is live at `now` and shows at
 * least one effect. Only what the decorations need — no admin fields.
 */
export function toPublicSeasonalTheme(
  row: SeasonalThemeRow | null,
  now: Date
): PublicSeasonalTheme | null {
  if (!row || !isSeasonalThemeKey(row.theme)) return null
  if (seasonalThemeStatus(row, now) !== 'live') return null

  const effects = normalizeSeasonalEffects(row.effects)
  const greetingEn = row.greetingEn?.trim()
  const theme: PublicSeasonalTheme = {
    key: row.theme,
    season: seasonKey(row.theme, row.startsAt, now),
    endsAt: iso(row.endsAt),
    snow: effects.snow.enabled ? { pages: effects.snow.pages } : null,
    lights: effects.lights.enabled,
    greeting:
      effects.greeting.enabled && greetingEn
        ? { en: greetingEn, ak: row.greetingAk?.trim() || null, linkUrl: row.greetingLinkUrl || null }
        : null
  }
  return theme.snow || theme.lights || theme.greeting ? theme : null
}

/** The settings for the admin page — the built-in defaults until the first save. */
export function toAdminSeasonalTheme(
  row: SeasonalThemeRow | null,
  now: Date = new Date()
): AdminSeasonalTheme {
  if (!row) return { isStored: false, updatedAt: null, settings: defaultSeasonalThemeSettings(now) }
  return {
    isStored: true,
    updatedAt: iso(row.updatedAt),
    settings: {
      isEnabled: row.isEnabled,
      theme: isSeasonalThemeKey(row.theme) ? row.theme : 'christmas',
      startsAt: iso(row.startsAt),
      endsAt: iso(row.endsAt),
      effects: normalizeSeasonalEffects(row.effects),
      greetingEn: row.greetingEn,
      greetingAk: row.greetingAk,
      greetingLinkUrl: row.greetingLinkUrl
    }
  }
}
```

- [ ] **Step 7: Run the tests — expect them to pass**

Run: `npx vitest run tests/unit/server/utils/transformSeasonalTheme.test.ts tests/unit/server/utils/seasonalThemeStore.test.ts`
Expected: PASS.

- [ ] **Step 8: Commit**

```bash
git add types/index.ts types/admin.ts server/utils/seasonalThemeStore.ts server/utils/transformSeasonalTheme.ts tests/unit/server/utils/seasonalThemeStore.test.ts tests/unit/server/utils/transformSeasonalTheme.test.ts
git commit -m "feat(seasonal): add seasonal theme store and DTOs"
```

---

## Task 7: Public API and cache rule

**Files:**
- Create: `ghana-audit-service/server/api/seasonal-theme.get.ts`
- Create: `ghana-audit-service/tests/unit/server/api/seasonal-theme.test.ts`
- Modify: `ghana-audit-service/nuxt.config.ts`

- [ ] **Step 1: Write the failing tests**

```typescript
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest'
import type { SeasonalThemeResponse } from '~/types'

// The real handler on the real Drizzle query builder; only the MySQL driver is
// replaced. Rows come back as arrays in column order, as mysql2 sends them.
const mocks = vi.hoisted(() => ({
  rows: [] as unknown[][],
  fail: false,
  logError: vi.fn()
}))

vi.mock('~/server/database', async () => {
  const { drizzle } = await import('drizzle-orm/mysql-proxy')
  const db = drizzle(async () => {
    if (mocks.fail) throw new Error('connect ECONNREFUSED')
    return { rows: mocks.rows }
  })
  return {
    getDatabase: () => db,
    getPool: vi.fn(),
    schema: await vi.importActual('~/server/database/schema')
  }
})

vi.mock('~/server/utils/logger', () => ({ logError: mocks.logError }))

vi.stubGlobal('defineEventHandler', (handler: unknown) => handler)

let handler: () => Promise<SeasonalThemeResponse>

beforeAll(async () => {
  handler = (await import('~/server/api/seasonal-theme.get')).default as unknown as typeof handler
})

beforeEach(() => {
  mocks.rows = []
  mocks.fail = false
  mocks.logError.mockReset()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-20T12:00:00.000Z'))
})

afterEach(() => {
  vi.useRealTimers()
})

/** The settings row: id, is_enabled, theme, starts_at, ends_at, effects, greetings, link, updated_by, updated_at. */
function stored(isEnabled = 1): unknown[] {
  return [
    1,
    isEnabled,
    'christmas',
    '2026-12-15 00:00:00',
    '2027-01-07 00:00:00',
    // mysql2 hands JSON columns over already parsed
    { snow: { enabled: true, pages: 'home' }, lights: { enabled: true }, greeting: { enabled: true } },
    "Season's Greetings",
    null,
    null,
    3,
    '2026-12-10 08:00:00'
  ]
}

describe('GET /api/seasonal-theme', () => {
  it('answers with the live theme', async () => {
    mocks.rows = [stored()]
    const { theme } = await handler()
    expect(theme).toMatchObject({
      key: 'christmas',
      season: 'christmas-2026',
      endsAt: '2027-01-07T00:00:00.000Z',
      snow: { pages: 'home' },
      lights: true
    })
    expect(theme?.greeting?.en).toBe("Season's Greetings")
  })

  it('answers null before anything has been saved, and while switched off', async () => {
    expect(await handler()).toEqual({ theme: null })
    mocks.rows = [stored(0)]
    expect(await handler()).toEqual({ theme: null })
  })

  it('answers null, and logs, when the database cannot be read', async () => {
    mocks.fail = true
    expect(await handler()).toEqual({ theme: null })
    expect(mocks.logError).toHaveBeenCalledWith('seasonal-theme', expect.any(Error))
  })
})
```

- [ ] **Step 2: Run them — expect failure**

Run: `npx vitest run tests/unit/server/api/seasonal-theme.test.ts`
Expected: FAIL — cannot resolve `~/server/api/seasonal-theme.get`.

- [ ] **Step 3: Implement `server/api/seasonal-theme.get.ts`**

```typescript
import type { SeasonalThemeResponse } from '~/types'
import { logError } from '../utils/logger'
import { loadSeasonalTheme } from '../utils/seasonalThemeStore'
import { toPublicSeasonalTheme } from '../utils/transformSeasonalTheme'

/**
 * The seasonal theme to decorate public pages with, if one is live right now
 * (admin: /admin/seasonal-theme).
 *
 * The browser asks once per full page load (components/seasonal/Effects.vue),
 * because public pages come from a shared page cache and can't carry it. The
 * route rule caches the answer for 30 s per pod. Decorations must never break
 * a page, so this never fails: any error is logged and answered with no theme.
 */
export default defineEventHandler(async (): Promise<SeasonalThemeResponse> => {
  try {
    return { theme: toPublicSeasonalTheme(await loadSeasonalTheme(), new Date()) }
  } catch (error) {
    logError('seasonal-theme', error)
    return { theme: null }
  }
})
```

- [ ] **Step 4: Run the tests — expect them to pass**

Run: `npx vitest run tests/unit/server/api/seasonal-theme.test.ts`
Expected: PASS.

- [ ] **Step 5: Add the route rule.** In `nuxt.config.ts`, directly after the `'/api/announcement'` rule:

```typescript
      // The seasonal theme (/admin/seasonal-theme) is read the same way, once per
      // full page load by components/seasonal/Effects.vue: one query per pod per
      // 30 s, and changes and schedule boundaries take effect within ~30 s.
      '/api/seasonal-theme': { cache: isDev ? false : { maxAge: 30, swr: false } },
```

- [ ] **Step 6: Commit**

```bash
git add server/api/seasonal-theme.get.ts tests/unit/server/api/seasonal-theme.test.ts nuxt.config.ts
git commit -m "feat(seasonal): serve the live seasonal theme to the public site"
```

---

## Task 8: Admin API and module gate

**Files:**
- Create: `ghana-audit-service/server/api/admin/seasonal-theme/index.ts`
- Create: `ghana-audit-service/tests/unit/server/api/admin/seasonal-theme.test.ts`
- Modify: `ghana-audit-service/server/utils/modules.ts`, `ghana-audit-service/tests/unit/utils/modules.test.ts`

- [ ] **Step 1: Write the failing handler tests**

```typescript
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest'
import type { AdminSeasonalTheme } from '~/types/admin'

// The handler with its store mocked: these tests are about permissions,
// validation and the audit trail (the store has its own tests).
const mocks = vi.hoisted(() => ({ load: vi.fn(), save: vi.fn(), audit: vi.fn() }))

vi.mock('~/server/utils/seasonalThemeStore', () => ({
  loadSeasonalTheme: mocks.load,
  saveSeasonalTheme: mocks.save
}))

vi.mock('~/server/database', async () => ({
  getDatabase: vi.fn(),
  getPool: vi.fn(),
  schema: await vi.importActual('~/server/database/schema')
}))

// Keep the real createChangesObject; only the audit write is replaced.
vi.mock('~/server/utils/auditLogger', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/server/utils/auditLogger')>()),
  logAuditAction: mocks.audit
}))

// h3 auto-imported helpers — stub BEFORE the dynamic import below.
vi.stubGlobal('defineEventHandler', (h: unknown) => h)
vi.stubGlobal('readBody', async (event: { body?: unknown }) => event.body)
vi.stubGlobal('createError', (input: object) => Object.assign(new Error('h3'), input))

type Event = {
  method: string
  body?: unknown
  context: { auth: { user: { id: number; role: string } } }
}

let handler: (event: Event) => Promise<AdminSeasonalTheme>

beforeAll(async () => {
  handler = (await import('~/server/api/admin/seasonal-theme/index')).default as unknown as typeof handler
})

const as = (role: string, method: string, body?: unknown): Event => ({
  method,
  body,
  context: { auth: { user: { id: 7, role } } }
})

const body = {
  isEnabled: true,
  theme: 'christmas',
  startsAt: '2026-12-15T00:00:00.000Z',
  endsAt: '2027-01-07T00:00:00.000Z',
  effects: {
    snow: { enabled: true, pages: 'home' },
    lights: { enabled: true },
    greeting: { enabled: true }
  },
  greetingEn: "Season's Greetings",
  greetingAk: null,
  greetingLinkUrl: null
}

function storedRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 1,
    ...body,
    startsAt: new Date(body.startsAt),
    endsAt: new Date(body.endsAt),
    updatedBy: 7,
    updatedAt: new Date('2026-12-10T08:00:00.000Z'),
    ...overrides
  }
}

beforeEach(() => {
  mocks.load.mockReset()
  mocks.save.mockReset()
  mocks.audit.mockReset()
})

describe('/api/admin/seasonal-theme', () => {
  it('shows a viewer the built-in defaults before the first save', async () => {
    mocks.load.mockResolvedValue(null)
    const result = await handler(as('viewer', 'GET'))
    expect(result.isStored).toBe(false)
    expect(result.settings.isEnabled).toBe(false)
  })

  it('does not let a viewer save', async () => {
    await expect(handler(as('viewer', 'PUT', body))).rejects.toMatchObject({ statusCode: 403 })
    expect(mocks.save).not.toHaveBeenCalled()
  })

  it('refuses an invalid body with field errors', async () => {
    await expect(handler(as('editor', 'PUT', { ...body, greetingEn: '' }))).rejects.toMatchObject({
      statusCode: 400,
      data: { errors: { greetingEn: expect.any(String) } }
    })
    expect(mocks.save).not.toHaveBeenCalled()
  })

  it("saves an editor's first set-up and logs it as created", async () => {
    mocks.load.mockResolvedValueOnce(null).mockResolvedValueOnce(storedRow())
    const result = await handler(as('editor', 'PUT', body))
    expect(mocks.save).toHaveBeenCalledWith(
      expect.objectContaining({ isEnabled: true, greetingEn: "Season's Greetings" }),
      7
    )
    expect(result.isStored).toBe(true)
    expect(mocks.audit).toHaveBeenCalledWith(expect.anything(), 'create', 'seasonal_theme', null, {
      after: result.settings
    })
  })

  it('logs only what changed on a later save', async () => {
    mocks.load
      .mockResolvedValueOnce(storedRow())
      .mockResolvedValueOnce(storedRow({ isEnabled: false }))
    await handler(as('editor', 'PUT', { ...body, isEnabled: false }))
    expect(mocks.audit).toHaveBeenCalledWith(expect.anything(), 'update', 'seasonal_theme', null, {
      before: { isEnabled: true },
      after: { isEnabled: false }
    })
  })

  it('refuses other methods', async () => {
    await expect(handler(as('admin', 'DELETE'))).rejects.toMatchObject({ statusCode: 405 })
  })
})
```

- [ ] **Step 2: Run them — expect failure**

Run: `npx vitest run tests/unit/server/api/admin/seasonal-theme.test.ts`
Expected: FAIL — cannot resolve the handler.

- [ ] **Step 3: Implement `server/api/admin/seasonal-theme/index.ts`**

```typescript
/**
 * Admin API for the seasonal theme (/admin/seasonal-theme).
 *
 *   GET — the settings (the built-in defaults until the first save)
 *   PUT — replace them
 *
 * There is no DELETE: switching off is a setting, and the greeting and dates
 * are worth keeping for next year.
 */
import type { H3Event } from 'h3'
import { requirePermission, getCurrentUser } from '../../../utils/adminHelpers'
import { logAuditAction, createChangesObject } from '../../../utils/auditLogger'
import { seasonalThemeSchema, validateBody } from '../../../utils/validation'
import { safeError } from '../../../utils/errors'
import { loadSeasonalTheme, saveSeasonalTheme } from '../../../utils/seasonalThemeStore'
import { toAdminSeasonalTheme } from '../../../utils/transformSeasonalTheme'

const AUDIT_ENTITY = 'seasonal_theme'

export default defineEventHandler(async (event) => {
  if (event.method === 'GET') return handleGet(event)
  if (event.method === 'PUT') return handleUpdate(event)

  throw createError({ statusCode: 405, statusMessage: 'Method Not Allowed' })
})

async function handleGet(event: H3Event) {
  requirePermission(event, 'read')

  try {
    return toAdminSeasonalTheme(await loadSeasonalTheme())
  } catch (error) {
    throw safeError('admin:seasonal-theme', error)
  }
}

async function handleUpdate(event: H3Event) {
  requirePermission(event, 'update')

  const user = getCurrentUser(event)
  const input = validateBody(seasonalThemeSchema, await readBody(event))

  try {
    const before = toAdminSeasonalTheme(await loadSeasonalTheme())
    await saveSeasonalTheme(input, user.id)
    const after = toAdminSeasonalTheme(await loadSeasonalTheme())

    await logAuditAction(
      event,
      before.isStored ? 'update' : 'create',
      AUDIT_ENTITY,
      null,
      // The built-in defaults are not something an admin entered.
      before.isStored
        ? createChangesObject({ ...before.settings }, { ...after.settings })
        : { after: { ...after.settings } }
    )

    return after
  } catch (error) {
    throw safeError('admin:seasonal-theme', error)
  }
}
```

- [ ] **Step 4: Run the handler tests — expect them to pass**

Run: `npx vitest run tests/unit/server/api/admin/seasonal-theme.test.ts`
Expected: PASS.

- [ ] **Step 5: Gate the folder on the content module.** In `server/utils/modules.ts`, `PATH_MODULE_MAP`, after `popups: 'content',`:

```typescript
  'seasonal-theme': 'content',
```

In `tests/unit/utils/modules.test.ts`, add this to the `moduleForPath` describe block:

```typescript
  it('gates the seasonal theme on the content module', () => {
    expect(moduleForPath('/api/admin/seasonal-theme')).toBe('content')
  })
```

- [ ] **Step 6: Run the module tests — expect them to pass** (including the guard that every admin API folder is mapped)

Run: `npx vitest run tests/unit/utils/modules.test.ts`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add server/api/admin/seasonal-theme server/utils/modules.ts tests/unit/server/api/admin/seasonal-theme.test.ts tests/unit/utils/modules.test.ts
git commit -m "feat(seasonal): add admin API for the seasonal theme"
```

---

## Task 9: `useSeasonalTheme` composable

**Files:**
- Create: `ghana-audit-service/tests/unit/composables/useSeasonalTheme.test.ts`
- Create: `ghana-audit-service/composables/useSeasonalTheme.ts`

- [ ] **Step 1: Write the failing tests**

```typescript
import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest'
import { computed, reactive, ref, type Ref } from 'vue'
import type { PublicSeasonalTheme } from '~/types'
import {
  SEASONAL_OPT_OUT_KEY,
  resetSeasonalTheme,
  useSeasonalTheme
} from '~/composables/useSeasonalTheme'

// Nuxt and VueUse auto-imports, as globals. They are read when
// useSeasonalTheme() runs, so stubbing after the import above is fine.
const state = new Map<string, Ref<unknown>>()
const route = reactive({ path: '/' })
const locale = ref('en')
const highContrast = ref(false)
const reducedMotion = ref<'reduce' | 'no-preference'>('no-preference')
const forcedColors = ref(false)
const clock = ref(new Date('2026-12-20T12:00:00.000Z'))

vi.stubGlobal('ref', ref)
vi.stubGlobal('computed', computed)
vi.stubGlobal('useState', (key: string, init: () => unknown) => {
  if (!state.has(key)) state.set(key, ref(init()))
  return state.get(key)
})
vi.stubGlobal('useRoute', () => route)
vi.stubGlobal('useI18n', () => ({ locale }))
vi.stubGlobal('useAccessibility', () => ({ highContrast }))
vi.stubGlobal('usePreferredReducedMotion', () => reducedMotion)
vi.stubGlobal('useMediaQuery', () => forcedColors)
vi.stubGlobal('useNow', () => clock)

// tests/setup.ts stubs $fetch with vi.fn().
const fetchMock = $fetch as unknown as Mock

const LIVE: PublicSeasonalTheme = {
  key: 'christmas',
  season: 'christmas-2026',
  endsAt: '2027-01-07T00:00:00.000Z',
  snow: { pages: 'home' },
  lights: true,
  greeting: { en: "Season's Greetings", ak: 'Akan greeting', linkUrl: null }
}

/** A fresh page load: no state, nothing asked yet. */
function newPageLoad() {
  state.clear()
  resetSeasonalTheme()
}

async function loaded() {
  const theme = useSeasonalTheme()
  await theme.load()
  return theme
}

beforeEach(() => {
  newPageLoad()
  localStorage.clear()
  route.path = '/'
  locale.value = 'en'
  highContrast.value = false
  reducedMotion.value = 'no-preference'
  forcedColors.value = false
  clock.value = new Date('2026-12-20T12:00:00.000Z')
  fetchMock.mockResolvedValue({ theme: LIVE })
})

describe('useSeasonalTheme', () => {
  it('asks for the theme once per page load', async () => {
    await loaded()
    await useSeasonalTheme().load()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock).toHaveBeenCalledWith('/api/seasonal-theme')
  })

  it('neither asks nor shows anything on CitizensEye pages', async () => {
    route.path = '/citizenseye'
    const theme = await loaded()
    expect(fetchMock).not.toHaveBeenCalled()
    expect(theme.greeting.value).toBeNull()
  })

  it('shows everything on the home page, and snow elsewhere only when set to every page', async () => {
    const theme = await loaded()
    expect(theme.snowAllowed(true)).toBe(true)
    expect(theme.snowAllowed(false)).toBe(false)
    expect(theme.showLights.value).toBe(true)
    expect(theme.animateLights.value).toBe(true)
    expect(theme.hasDecorations.value).toBe(true)
    expect(theme.greeting.value).toEqual({ text: "Season's Greetings", linkUrl: null })
  })

  it('drops the snow and stills the lights when the device prefers reduced motion', async () => {
    reducedMotion.value = 'reduce'
    const theme = await loaded()
    expect(theme.snowAllowed(true)).toBe(false)
    expect(theme.showLights.value).toBe(true)
    expect(theme.animateLights.value).toBe(false)
  })

  it('does the same with Data Saver on', async () => {
    Object.defineProperty(navigator, 'connection', { value: { saveData: true }, configurable: true })
    try {
      const theme = await loaded()
      expect(theme.snowAllowed(true)).toBe(false)
      expect(theme.animateLights.value).toBe(false)
    } finally {
      Reflect.deleteProperty(navigator, 'connection')
    }
  })

  it('shows no decorations in high-contrast or forced-colours mode, but keeps the greeting', async () => {
    highContrast.value = true
    const theme = await loaded()
    expect(theme.snowAllowed(true)).toBe(false)
    expect(theme.showLights.value).toBe(false)
    expect(theme.hasDecorations.value).toBe(false)
    expect(theme.greeting.value).not.toBeNull()

    highContrast.value = false
    forcedColors.value = true
    expect(theme.showLights.value).toBe(false)
  })

  it('remembers "off" for this season only', async () => {
    const theme = await loaded()
    theme.setEffectsOn(false)
    expect(localStorage.getItem(SEASONAL_OPT_OUT_KEY)).toBe('christmas-2026')
    expect(theme.optedOut.value).toBe(true)
    expect(theme.snowAllowed(true)).toBe(false)
    expect(theme.showLights.value).toBe(false)
    expect(theme.greeting.value).not.toBeNull()

    newPageLoad()
    expect((await loaded()).optedOut.value).toBe(true)

    newPageLoad()
    fetchMock.mockResolvedValue({ theme: { ...LIVE, season: 'christmas-2027' } })
    expect((await loaded()).optedOut.value).toBe(false)
  })

  it('turns the effects back on', async () => {
    const theme = await loaded()
    theme.setEffectsOn(false)
    theme.setEffectsOn(true)
    expect(localStorage.getItem(SEASONAL_OPT_OUT_KEY)).toBeNull()
    expect(theme.optedOut.value).toBe(false)
  })

  it('shows the Akan greeting on Akan pages', async () => {
    locale.value = 'ak'
    expect((await loaded()).greeting.value?.text).toBe('Akan greeting')
  })

  it('takes everything down at the end time on a page left open', async () => {
    const theme = await loaded()
    clock.value = new Date('2027-01-07T00:00:00.000Z')
    expect(theme.active.value).toBe(false)
    expect(theme.greeting.value).toBeNull()
    expect(theme.snowAllowed(true)).toBe(false)
  })

  it('shows nothing when the request fails', async () => {
    fetchMock.mockRejectedValue(new Error('offline'))
    const theme = await loaded()
    expect(theme.theme.value).toBeNull()
    expect(theme.hasDecorations.value).toBe(false)
  })
})
```

- [ ] **Step 2: Run them — expect failure**

Run: `npx vitest run tests/unit/composables/useSeasonalTheme.test.ts`
Expected: FAIL — cannot resolve `~/composables/useSeasonalTheme`.

- [ ] **Step 3: Implement `composables/useSeasonalTheme.ts`**

```typescript
import type { PublicSeasonalTheme, SeasonalThemeResponse } from '~/types'
import { seasonalGreetingText, seasonalThemeExcluded } from '~/utils/seasonalTheme'

/** localStorage: the season (e.g. "christmas-2026") this visitor turned the effects off for. */
export const SEASONAL_OPT_OUT_KEY = 'gas-seasonal-effects-off'

// One request per full page load, like the pop-up: in-app navigation keeps
// what was loaded. Module scope lives exactly as long as the loaded page.
let loadStarted = false

/** Test hook: forget that this page load already asked for the theme. */
export function resetSeasonalTheme() {
  loadStarted = false
}

function readOptOut(): string | null {
  try {
    return localStorage.getItem(SEASONAL_OPT_OUT_KEY)
  } catch {
    return null
  }
}

function prefersSavingData(): boolean {
  if (!import.meta.client) return false
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
  return connection?.saveData === true
}

/**
 * The seasonal theme set at /admin/seasonal-theme (snow, lights, greeting) and
 * what this visitor gets of it.
 *
 * Loaded in the browser after the page is up — public pages come from a shared
 * page cache, so their HTML can't carry it — by components/seasonal/Effects.vue,
 * on pages with the default layout only. Nothing is shown during SSR.
 *
 * The rules (spec §6): snow needs motion (no reduced motion, no Data Saver) and
 * the home page unless set to every page; lights stay still without motion;
 * high-contrast and forced-colours modes get no decorations; the greeting is
 * text and stays; the visitor's "off" lasts the season; CitizensEye pages get
 * nothing.
 */
export function useSeasonalTheme() {
  const theme = useState<PublicSeasonalTheme | null>('seasonal-theme', () => null)
  const optedOutSeason = useState<string | null>('seasonal-theme-opt-out', () => null)
  const route = useRoute()
  const { locale } = useI18n()
  const { highContrast } = useAccessibility()
  const reducedMotion = usePreferredReducedMotion()
  const forcedColors = useMediaQuery('(forced-colors: active)')
  // Checked once a minute, so a page left open past the end drops the decorations.
  const now = import.meta.client ? useNow({ interval: 60_000 }) : ref(new Date())

  const excludedHere = computed(() => seasonalThemeExcluded(route.path))

  /** Live (by this browser's clock too), and not on a page that never shows it. */
  const active = computed(() => {
    const value = theme.value
    if (!value || excludedHere.value) return false
    return !value.endsAt || new Date(value.endsAt).getTime() > now.value.getTime()
  })

  const plainDisplay = computed(() => highContrast.value || forcedColors.value)
  const motionAllowed = computed(() => reducedMotion.value !== 'reduce' && !prefersSavingData())
  const optedOut = computed(
    () => Boolean(theme.value) && optedOutSeason.value === theme.value?.season
  )

  const decorated = computed(() => active.value && !plainDisplay.value)
  /** Snow or lights could show here: the "Festive effects" button is offered. */
  const hasDecorations = computed(
    () => decorated.value && Boolean(theme.value?.snow || theme.value?.lights)
  )
  const showLights = computed(
    () => decorated.value && Boolean(theme.value?.lights) && !optedOut.value
  )
  const animateLights = computed(() => showLights.value && motionAllowed.value)

  /** Snow on this page? `onHomePage`: the home page, in any language. */
  function snowAllowed(onHomePage: boolean): boolean {
    const snow = theme.value?.snow
    return Boolean(
      decorated.value &&
        snow &&
        !optedOut.value &&
        motionAllowed.value &&
        (snow.pages === 'all' || onHomePage)
    )
  }

  const greeting = computed(() => {
    const value = theme.value?.greeting
    if (!active.value || !value) return null
    return { text: seasonalGreetingText(value, locale.value), linkUrl: value.linkUrl }
  })

  async function load() {
    if (loadStarted || excludedHere.value) return
    loadStarted = true
    optedOutSeason.value = readOptOut()
    try {
      theme.value = (await $fetch<SeasonalThemeResponse>('/api/seasonal-theme')).theme
    } catch {
      // Decorations must never break a page: no theme.
    }
  }

  /** The "Festive effects" button: off for the rest of this season, or on again. */
  function setEffectsOn(on: boolean) {
    const season = theme.value?.season
    if (!season) return
    optedOutSeason.value = on ? null : season
    try {
      if (on) localStorage.removeItem(SEASONAL_OPT_OUT_KEY)
      else localStorage.setItem(SEASONAL_OPT_OUT_KEY, season)
    } catch {
      // Storage unavailable (private mode): the choice lasts until the next page load.
    }
  }

  return {
    theme,
    active,
    optedOut,
    hasDecorations,
    showLights,
    animateLights,
    snowAllowed,
    greeting,
    load,
    setEffectsOn
  }
}
```

- [ ] **Step 4: Run the tests — expect them to pass**

Run: `npx vitest run tests/unit/composables/useSeasonalTheme.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add composables/useSeasonalTheme.ts tests/unit/composables/useSeasonalTheme.test.ts
git commit -m "feat(seasonal): add useSeasonalTheme composable"
```

---

## Task 10: Decoration components

**Files:**
- Create: `ghana-audit-service/components/seasonal/Lights.vue`, `Greeting.vue`, `EffectsToggle.vue`, `Snowfall.vue`, `Effects.vue`
- Create: `ghana-audit-service/tests/unit/components/seasonal/Lights.test.ts`, `Greeting.test.ts`, `EffectsToggle.test.ts`, `Snowfall.test.ts`, `Effects.test.ts`

The auto-import names follow the folder: `<SeasonalLights>`, `<SeasonalGreeting>`, `<SeasonalEffectsToggle>`, `<SeasonalSnowfall>` (`<LazySeasonalSnowfall>`) and `<SeasonalEffects>`.

- [ ] **Step 1: Write the failing component tests**

`tests/unit/components/seasonal/Lights.test.ts`:

```typescript
import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import Lights from '~/components/seasonal/Lights.vue'

describe('SeasonalLights', () => {
  it('is decoration only: hidden from screen readers, the pointer and print', () => {
    const root = mount(Lights).get('[data-testid="seasonal-lights"]')
    expect(root.attributes('aria-hidden')).toBe('true')
    expect(root.classes()).toEqual(expect.arrayContaining(['pointer-events-none', 'print:hidden']))
  })

  it('glows only when animated', () => {
    expect(mount(Lights, { props: { animated: true } }).classes()).toContain(
      'seasonal-lights--animated'
    )
    expect(mount(Lights, { props: { animated: false } }).classes()).not.toContain(
      'seasonal-lights--animated'
    )
  })
})
```

`tests/unit/components/seasonal/Greeting.test.ts`:

```typescript
import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { computed, defineComponent, h } from 'vue'
import Greeting from '~/components/seasonal/Greeting.vue'

vi.stubGlobal('computed', computed)
vi.stubGlobal('useLocalePath', () => (path: string) => path)

const NuxtLink = defineComponent({
  props: { to: { type: String, required: true } },
  setup(props, { slots }) {
    return () => h('a', { href: props.to, 'data-router-link': '' }, slots.default?.())
  }
})

const mountGreeting = (props: { text: string; linkUrl?: string | null }) =>
  mount(Greeting, { props, global: { stubs: { NuxtLink } } })

describe('SeasonalGreeting', () => {
  it('shows the text as text, never as HTML, with the full text as a tooltip', () => {
    const wrapper = mountGreeting({ text: "<b>Season's Greetings</b>" })
    expect(wrapper.find('b').exists()).toBe(false)
    expect(wrapper.text()).toBe("<b>Season's Greetings</b>")
    expect(wrapper.get('p').attributes('title')).toBe("<b>Season's Greetings</b>")
  })

  it('links a path on this site through the router, and other addresses as plain links', () => {
    const internal = mountGreeting({ text: 'Read the message', linkUrl: '/media/news/x' })
    expect(internal.get('a').attributes('href')).toBe('/media/news/x')
    expect(internal.get('a').attributes('data-router-link')).toBeDefined()

    const external = mountGreeting({ text: 'Read the message', linkUrl: 'https://www.gov.gh/x' })
    expect(external.get('a').attributes('href')).toBe('https://www.gov.gh/x')
    expect(external.get('a').attributes('data-router-link')).toBeUndefined()
  })
})
```

`tests/unit/components/seasonal/EffectsToggle.test.ts`:

```typescript
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { ref } from 'vue'
import EffectsToggle from '~/components/seasonal/EffectsToggle.vue'

const optedOut = ref(false)
const setEffectsOn = vi.fn((on: boolean) => {
  optedOut.value = !on
})
vi.stubGlobal('useSeasonalTheme', () => ({ optedOut, setEffectsOn }))

const mountToggle = () =>
  mount(EffectsToggle, {
    global: { mocks: { $t: (key: string) => key }, stubs: { Icon: true } }
  })

describe('SeasonalEffectsToggle', () => {
  beforeEach(() => {
    optedOut.value = false
    setEffectsOn.mockClear()
  })

  it('is a toggle button named "Festive effects", pressed while the effects are on', () => {
    const button = mountToggle().get('button')
    expect(button.attributes('type')).toBe('button')
    expect(button.attributes('aria-pressed')).toBe('true')
    expect(button.text()).toBe('seasonal.effects')
    expect(button.attributes('title')).toBe('seasonal.turnOff')
  })

  it('turns the effects off and on again, keeping its name', async () => {
    const wrapper = mountToggle()
    await wrapper.get('button').trigger('click')
    expect(setEffectsOn).toHaveBeenLastCalledWith(false)
    expect(wrapper.get('button').attributes('aria-pressed')).toBe('false')
    expect(wrapper.get('button').text()).toBe('seasonal.effects')
    expect(wrapper.get('button').attributes('title')).toBe('seasonal.turnOn')

    await wrapper.get('button').trigger('click')
    expect(setEffectsOn).toHaveBeenLastCalledWith(true)
  })
})
```

`tests/unit/components/seasonal/Snowfall.test.ts`:

```typescript
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { onMounted, ref, watch } from 'vue'
import Snowfall from '~/components/seasonal/Snowfall.vue'

const raf = { pause: vi.fn(), resume: vi.fn() }

vi.stubGlobal('ref', ref)
vi.stubGlobal('watch', watch)
vi.stubGlobal('onMounted', onMounted)
vi.stubGlobal('useColorMode', () => ref('light'))
vi.stubGlobal('useDocumentVisibility', () => ref('visible'))
vi.stubGlobal('useRafFn', () => raf)
vi.stubGlobal('useDebounceFn', (fn: () => void) => fn)
vi.stubGlobal('useResizeObserver', vi.fn())

describe('SeasonalSnowfall', () => {
  beforeEach(() => {
    raf.pause.mockClear()
    raf.resume.mockClear()
  })

  it('is decoration only, fixed over the page under the header', () => {
    const canvas = mount(Snowfall).get('canvas')
    expect(canvas.attributes('aria-hidden')).toBe('true')
    expect(canvas.classes()).toEqual(
      expect.arrayContaining(['fixed', 'inset-0', 'z-seasonal', 'pointer-events-none', 'print:hidden'])
    )
  })

  it('fills its parent instead when contained (the admin preview)', () => {
    const canvas = mount(Snowfall, { props: { contained: true } }).get('canvas')
    expect(canvas.classes()).toContain('absolute')
    expect(canvas.classes()).not.toContain('fixed')
  })

  it('starts falling once mounted', () => {
    mount(Snowfall)
    expect(raf.resume).toHaveBeenCalled()
  })
})
```

`tests/unit/components/seasonal/Effects.test.ts`:

```typescript
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { computed, defineComponent, h, onMounted, reactive, watch } from 'vue'
import Effects from '~/components/seasonal/Effects.vue'

const load = vi.fn()
const snowAllowed = vi.fn((onHomePage: boolean) => onHomePage)
const route = reactive({ path: '/' })

vi.stubGlobal('computed', computed)
vi.stubGlobal('watch', watch)
vi.stubGlobal('onMounted', onMounted)
vi.stubGlobal('useRoute', () => route)
vi.stubGlobal('useLocalePath', () => (path: string) => path)
vi.stubGlobal('useSeasonalTheme', () => ({ load, snowAllowed }))

// Stands in for the lazily loaded snow (a render function: tests have no template compiler).
const LazySeasonalSnowfall = defineComponent({ render: () => h('canvas') })

const mountEffects = () => mount(Effects, { global: { stubs: { LazySeasonalSnowfall } } })

describe('SeasonalEffects', () => {
  beforeAll(() => {
    // Run idle work straight away, on the window object the component reads.
    Object.defineProperty(window, 'requestIdleCallback', {
      configurable: true,
      value: (task: () => void) => {
        task()
        return 1
      }
    })
  })

  beforeEach(() => {
    load.mockClear()
    route.path = '/'
  })

  it('loads the theme once the browser is idle', async () => {
    mountEffects()
    await flushPromises()
    expect(load).toHaveBeenCalled()
  })

  it('shows the snow only where it is allowed', async () => {
    expect(mountEffects().find('canvas').exists()).toBe(true)
    route.path = '/reports'
    expect(mountEffects().find('canvas').exists()).toBe(false)
  })
})
```

- [ ] **Step 2: Run them — expect failure**

Run: `npx vitest run tests/unit/components/seasonal`
Expected: FAIL — the components don't exist yet.

- [ ] **Step 3: Implement `components/seasonal/Lights.vue`**

```vue
<template>
  <div
    aria-hidden="true"
    data-testid="seasonal-lights"
    class="seasonal-lights pointer-events-none absolute inset-x-0 bottom-0 z-10 h-4 translate-y-1/2 print:hidden"
    :class="{ 'seasonal-lights--animated': animated }"
  >
    <span class="seasonal-lights__wire" />
    <span
      v-for="bulb in BULBS"
      :key="bulb.name"
      class="seasonal-lights__bulbs"
      :style="{ '--bulb-color': bulb.color, '--bulb-offset': bulb.offset, animationDelay: bulb.delay }"
    />
  </div>
</template>

<script setup lang="ts">
  /**
   * String lights along the bottom edge of the top bar (seasonal theme).
   * Decorative: hidden from screen readers and the pointer, never printed.
   * Absolutely positioned, so the page doesn't move when they appear.
   *
   * Each colour is one repeating layer of bulbs with a dark ring (red vanishes
   * on the green bar and gold on the white header without it). The layers glow
   * in turn — a 4.8 s fade, never a flash — and stand still when `animated` is
   * false (or under the global prefers-reduced-motion rule).
   */
  withDefaults(defineProps<{ animated?: boolean }>(), { animated: true })

  // Ghana red, gold, a light green and white: a bulb every 32 px, each colour 8 px on.
  const BULBS = [
    { name: 'red', color: '#CE1126', offset: '0px', delay: '0s' },
    { name: 'gold', color: '#FCD116', offset: '8px', delay: '0.6s' },
    { name: 'green', color: '#2FBF71', offset: '16px', delay: '1.2s' },
    { name: 'white', color: '#FFFFFF', offset: '24px', delay: '1.8s' }
  ]
</script>

<style scoped>
  .seasonal-lights__wire {
    position: absolute;
    inset-inline: 0;
    top: 3px;
    border-top: 1px solid rgb(0 0 0 / 0.35);
  }

  .seasonal-lights__bulbs {
    position: absolute;
    inset: 0;
    background-image: radial-gradient(
      circle at center,
      var(--bulb-color) 0 3.5px,
      rgb(0 0 0 / 0.45) 3.5px 4.5px,
      transparent 5px
    );
    background-size: 32px 16px;
    background-position: var(--bulb-offset) 0;
    background-repeat: repeat-x;
  }

  .seasonal-lights--animated .seasonal-lights__bulbs {
    animation: seasonal-glow 2.4s ease-in-out infinite alternate;
  }

  @keyframes seasonal-glow {
    from {
      opacity: 0.45;
    }
    to {
      opacity: 1;
    }
  }
</style>
```

- [ ] **Step 4: Implement `components/seasonal/Greeting.vue`**

```vue
<template>
  <p class="truncate text-sm text-white" :title="text" data-testid="seasonal-greeting">
    <NuxtLink
      v-if="isInternal"
      :to="localePath(linkUrl as string)"
      class="text-white underline-offset-2 hover:underline"
    >
      {{ text }}
    </NuxtLink>
    <a v-else-if="linkUrl" :href="linkUrl" class="text-white underline-offset-2 hover:underline">
      {{ text }}
    </a>
    <template v-else>{{ text }}</template>
  </p>
</template>

<script setup lang="ts">
  /**
   * The seasonal greeting in the top bar: one line of admin-written text,
   * optionally a link. Rendered as text, never HTML; white on the green bar
   * (6.61:1 — gold would fail at this size). Cut short with an ellipsis when it
   * doesn't fit; the tooltip has it all.
   */
  const props = defineProps<{ text: string; linkUrl?: string | null }>()

  const localePath = useLocalePath()
  const isInternal = computed(() => Boolean(props.linkUrl?.startsWith('/')))
</script>
```

- [ ] **Step 5: Implement `components/seasonal/EffectsToggle.vue`**

```vue
<template>
  <button
    type="button"
    class="touch-target-area flex items-center justify-center rounded p-1 text-white transition-colors hover:bg-white/15 focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
    :aria-pressed="!optedOut"
    :title="optedOut ? $t('seasonal.turnOn') : $t('seasonal.turnOff')"
    data-testid="seasonal-toggle"
    @click="setEffectsOn(optedOut)"
  >
    <Icon name="heroicons:sparkles" class="h-4 w-4" aria-hidden="true" />
    <span class="sr-only">{{ $t('seasonal.effects') }}</span>
  </button>
</template>

<script setup lang="ts">
  /**
   * Turns the seasonal decorations (snow, lights) off and on for this visitor,
   * for the rest of the season — the "pause, stop, hide" control WCAG 2.2.2
   * asks for. The name stays "Festive effects"; aria-pressed says whether they
   * are on. 24 px, like the controls beside it, with a 44 px hit area.
   */
  const { optedOut, setEffectsOn } = useSeasonalTheme()
</script>
```

- [ ] **Step 6: Implement `components/seasonal/Snowfall.vue`**

```vue
<template>
  <canvas
    ref="canvas"
    aria-hidden="true"
    data-testid="seasonal-snow"
    class="pointer-events-none print:hidden"
    :class="contained ? 'absolute inset-0 h-full w-full' : 'fixed inset-0 z-seasonal h-full w-full'"
  />
</template>

<script setup lang="ts">
  import { createFlake, flakeCount, stepFlakes, type Flake } from '~/utils/snowfall'

  /**
   * Falling snow (seasonal theme). Decorative: hidden from screen readers,
   * ignores the pointer, never printed. Mount it only when motion is allowed —
   * useSeasonalTheme() decides; the global prefers-reduced-motion CSS rule does
   * not reach a canvas. `contained` fills the parent (the admin preview)
   * instead of the window.
   *
   * At most 30 frames a second, paused while the tab is hidden; the numbers
   * are in utils/snowfall.ts.
   */
  withDefaults(defineProps<{ contained?: boolean }>(), { contained: false })

  const canvas = ref<HTMLCanvasElement | null>(null)
  const colorMode = useColorMode()
  const visibility = useDocumentVisibility()

  let context: CanvasRenderingContext2D | null = null
  let flakes: Flake[] = []
  let width = 0
  let height = 0

  function lowPower(): boolean {
    return (
      (navigator.hardwareConcurrency || 8) <= 4 || window.matchMedia('(pointer: coarse)').matches
    )
  }

  function resize() {
    const element = canvas.value
    if (!element) return
    // The canvas's own box — not 100vw, which includes the scrollbar.
    const box = element.getBoundingClientRect()
    if (!box.width || !box.height) return
    const ratio = Math.min(window.devicePixelRatio || 1, 2)
    width = box.width
    height = box.height
    element.width = Math.round(width * ratio)
    element.height = Math.round(height * ratio)
    context = element.getContext('2d')
    context?.setTransform(ratio, 0, 0, ratio, 0, 0)
    const count = flakeCount(width, height, lowPower())
    if (flakes.length !== count) {
      flakes = Array.from({ length: count }, () => createFlake(width, height))
    }
  }

  function draw() {
    if (!context) return
    context.clearRect(0, 0, width, height)
    // White disappears on the white page: give it a faint edge in light mode.
    const edged = colorMode.value !== 'dark'
    context.fillStyle = '#ffffff'
    context.strokeStyle = 'rgba(100, 116, 139, 0.55)'
    context.lineWidth = 0.75
    for (const flake of flakes) {
      context.globalAlpha = flake.opacity
      context.beginPath()
      context.arc(flake.x, flake.y, flake.radius, 0, Math.PI * 2)
      context.fill()
      if (edged) context.stroke()
    }
    context.globalAlpha = 1
  }

  const { pause, resume } = useRafFn(
    ({ delta }) => {
      stepFlakes(flakes, delta / 1000, width, height)
      draw()
    },
    { fpsLimit: 30, immediate: false }
  )

  const resizeSoon = useDebounceFn(resize, 200)
  useResizeObserver(canvas, () => {
    void resizeSoon()
  })

  watch(visibility, (state) => (state === 'hidden' ? pause() : resume()))

  onMounted(() => {
    resize()
    if (visibility.value !== 'hidden') resume()
  })
</script>
```

`fpsLimit` is a `useRafFn` option in the installed VueUse (12.8.2; checked in its `index.d.mts`).

- [ ] **Step 7: Implement `components/seasonal/Effects.vue`**

```vue
<template>
  <LazySeasonalSnowfall v-if="showSnow" />
</template>

<script setup lang="ts">
  /**
   * Starts the seasonal theme on public pages (mounted once, in
   * layouts/default.vue) and shows the snow. The lights, greeting and
   * "Festive effects" button are in the top bar (components/common/AppHeader.vue).
   *
   * Loaded once the page is up and the browser is idle, so it never competes
   * with the page itself. A visitor who starts on a page without the theme
   * (CitizensEye) gets it on the first page that has it; load() asks only once.
   */
  const route = useRoute()
  const localePath = useLocalePath()
  const { load, snowAllowed } = useSeasonalTheme()

  const showSnow = computed(() => snowAllowed(route.path === localePath('/')))

  function whenIdle(task: () => void) {
    if ('requestIdleCallback' in window) window.requestIdleCallback(() => task(), { timeout: 3000 })
    else setTimeout(task, 300)
  }

  onMounted(() => {
    watch(
      () => route.path,
      () => whenIdle(() => void load()),
      { immediate: true }
    )
  })
</script>
```

- [ ] **Step 8: Run the component tests — expect them to pass**

Run: `npx vitest run tests/unit/components/seasonal`
Expected: PASS.

- [ ] **Step 9: Commit**

```bash
git add components/seasonal tests/unit/components/seasonal
git commit -m "feat(seasonal): add snow, lights, greeting and festive effects button"
```

---

## Task 11: Wire into the layout, header, Tailwind and i18n

**Files:**
- Modify: `ghana-audit-service/layouts/default.vue`
- Modify: `ghana-audit-service/components/common/AppHeader.vue`
- Modify: `ghana-audit-service/tailwind.config.ts`
- Modify: `ghana-audit-service/i18n/locales/en.json`, `ghana-audit-service/i18n/locales/ak.json`

- [ ] **Step 1: Add the z-index token.** In `tailwind.config.ts`, `zIndex`:

```typescript
      zIndex: {
        dropdown: '100',
        // Seasonal snow (components/seasonal/Snowfall.vue): over page content, under
        // the sticky header (200), the full-screen PDF reader (300) and dialogs (400+).
        seasonal: '150',
        sticky: '200',
```

- [ ] **Step 2: Add the interface text.** In `i18n/locales/en.json`, add a top-level group after `announcement`:

```json
  "seasonal": {
    "effects": "Festive effects",
    "turnOff": "Turn off festive effects",
    "turnOn": "Turn on festive effects"
  },
```

In `i18n/locales/ak.json`, add the same keys with the translator's Akan wording. If the wording isn't ready yet, leave the keys out of `ak.json` — Akan pages fall back to English — and enter them at `/admin/languages/ak` later. Don't copy the English text into `ak.json`.

- [ ] **Step 3: Mount the effects in `layouts/default.vue`**, after `<CommonSiteAnnouncement />`:

```vue
    <!-- Seasonal theme (admin: /admin/seasonal-theme): loads client-side and shows
         the snow. The lights, greeting and button are in the header's top bar. -->
    <SeasonalEffects />
```

- [ ] **Step 4: Add the top-bar slot and the lights to `components/common/AppHeader.vue`**

Make the top bar `relative`, add `gap-3` to its row, put the slot between the contact links and the controls, and add the lights at the end of the bar:

```vue
    <!-- Top Bar -->
    <div class="relative bg-primary text-white py-2 text-sm">
      <div class="container">
        <div class="flex justify-between items-center gap-3">
          <!-- Contact Info … (unchanged) -->
          <div class="hidden md:flex gap-6">…</div>

          <!-- Seasonal greeting + "Festive effects" button (admin: /admin/seasonal-theme).
               Always rendered, empty until the theme loads in the browser, so nothing
               else in the bar moves when they arrive. Below md it comes last, so the
               controls keep their place at the left edge. -->
          <div
            class="order-last flex min-w-0 flex-1 items-center justify-end gap-2 md:order-none md:justify-center"
          >
            <SeasonalGreeting
              v-if="seasonalGreeting"
              class="min-w-0"
              :text="seasonalGreeting.text"
              :link-url="seasonalGreeting.linkUrl"
            />
            <SeasonalEffectsToggle v-if="hasDecorations" class="shrink-0" />
          </div>

          <!-- Right: Accessibility + Language + Our Apps … (unchanged) -->
          <div class="flex items-center gap-2 md:gap-3">…</div>
        </div>
      </div>

      <!-- Seasonal string lights along the bar's bottom edge -->
      <SeasonalLights v-if="showLights" :animated="animateLights" />
    </div>
```

In the `<script setup>`, after `useSiteContact()`:

```typescript
  // Seasonal theme (admin: /admin/seasonal-theme) — filled in the browser after load.
  const {
    greeting: seasonalGreeting,
    hasDecorations,
    showLights,
    animateLights
  } = useSeasonalTheme()
```

- [ ] **Step 5: Run the full unit suite, typecheck and lint**

```bash
npm run test:run
npm run typecheck
npm run lint
```

Expected: all pass. The header tests (if any) and `tests/unit/components/nestedLinks.test.ts` still pass. The greeting's link is not nested in another link.

- [ ] **Step 6: Look at it in the browser** (`npm run dev`, with MySQL running). Temporarily save a live theme through the admin API (or `db:studio`), then check:
  - **Layout at 360 px, 768 px and 1280 px:** the controls don't move when the greeting and button appear, the bar doesn't grow, and the lights straddle the bar's bottom edge.
  - **Dark mode:** the flakes are white without an edge.
  - **Reduced motion** (DevTools → Rendering → Emulate CSS prefers-reduced-motion): no snow, and the lights are still.
  - **High contrast** (the site's eye button): no decorations, and the greeting stays.

- [ ] **Step 7: Commit**

```bash
git add layouts/default.vue components/common/AppHeader.vue tailwind.config.ts i18n/locales/en.json i18n/locales/ak.json
git commit -m "feat(seasonal): show the seasonal theme on public pages"
```

---

## Task 12: Admin page, sidebar and page gate

**Files:**
- Create: `ghana-audit-service/pages/admin/seasonal-theme/index.vue`
- Modify: `ghana-audit-service/components/admin/layout/AdminSidebar.vue`
- Modify: `ghana-audit-service/composables/useAdminAuth.ts`, `ghana-audit-service/tests/unit/composables/adminPageModules.test.ts`

- [ ] **Step 1: Write the failing page-gate test.** In `tests/unit/composables/adminPageModules.test.ts`:

```typescript
  it('gates the seasonal theme page on the content module', () => {
    expect(moduleForAdminPage('/admin/seasonal-theme')).toBe('content')
  })
```

Run: `npx vitest run tests/unit/composables/adminPageModules.test.ts`
Expected: FAIL — `null` instead of `'content'`.

- [ ] **Step 2: Add the page gate.** In `composables/useAdminAuth.ts`, `ADMIN_PAGE_MODULES`, after the pop-ups entry:

```typescript
  { prefix: '/admin/seasonal-theme', module: 'content' },
```

Run the test again — expected: PASS.

- [ ] **Step 3: Add the sidebar link and icon.** In `components/admin/layout/AdminSidebar.vue`, Content section, after the Pop-ups link:

```vue
          <SidebarLink
            to="/admin/seasonal-theme"
            icon="sparkles"
            label="Seasonal Theme"
            :collapsed="isCollapsed"
          />
```

Add this to the `icons` map of `SidebarIcon` (Heroicons v1 outline "sparkles"):

```typescript
        sparkles:
          'M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z',
```

- [ ] **Step 4: Create `pages/admin/seasonal-theme/index.vue`**

```vue
<template>
  <div>
    <header class="mb-6">
      <h1 class="text-2xl font-bold text-gray-900 dark:text-white">Seasonal Theme</h1>
      <p class="mt-1 max-w-3xl text-sm text-gray-600 dark:text-gray-400">
        Festive decorations on the public website — falling snow, string lights along the green
        bar at the top and a short greeting — for the dates you set. Visitors see changes within
        about 30 seconds, on their next page load.
      </p>
    </header>

    <div v-if="loading" class="flex justify-center py-12">
      <UiLoadingSpinner />
    </div>

    <form v-else class="grid gap-6 lg:grid-cols-3" novalidate @submit.prevent="save">
      <div class="space-y-6 lg:col-span-2">
        <!-- Status: what visitors see now (the saved settings) -->
        <section class="rounded-lg bg-white p-6 shadow dark:bg-gray-800">
          <h2 class="mb-2 text-lg font-semibold text-gray-900 dark:text-white">Status</h2>
          <p
            role="status"
            data-testid="seasonal-status"
            class="text-sm font-medium text-gray-800 dark:text-gray-100"
          >
            {{ statusText }}
          </p>
          <p v-if="noEndWarning" class="mt-2 text-sm text-amber-800 dark:text-amber-300">
            No end date — the decorations stay up until someone switches them off.
          </p>
          <p v-if="hasChanges" class="mt-2 text-sm text-gray-600 dark:text-gray-400">
            You have unsaved changes. The status shows what visitors see now.
          </p>
        </section>

        <!-- Theme and dates -->
        <section class="space-y-4 rounded-lg bg-white p-6 shadow dark:bg-gray-800">
          <h2 class="text-lg font-semibold text-gray-900 dark:text-white">Theme and dates</h2>
          <AdminFormAdminSwitch
            id="seasonal-enabled"
            v-model="form.isEnabled"
            label="Show the seasonal theme"
            description="Switch off to take the decorations down, whatever the dates say."
            :disabled="!canEdit"
          />
          <AdminFormAdminSelect
            v-model="themeKey"
            label="Theme"
            :options="themeOptions"
            :disabled="!canEdit"
          />
          <UiDateTimePicker
            v-model="form.startsAt"
            label="Starts"
            mode="datetime"
            help-text="Ghana time (GMT). Leave empty to start as soon as it is switched on."
            :error="errors.startsAt"
            :disabled="!canEdit"
          />
          <UiDateTimePicker
            v-model="form.endsAt"
            label="Ends"
            mode="datetime"
            help-text="Ghana time (GMT). The decorations come down at this moment. Leave empty to keep them up until switched off."
            :error="errors.endsAt"
            :disabled="!canEdit"
          />
          <div class="flex flex-wrap items-center gap-3">
            <button
              type="button"
              class="btn btn-outline btn-sm"
              :disabled="!canEdit"
              @click="fillSeasonDates"
            >
              Use {{ presetLabel }} season dates ({{ seasonLabel }})
            </button>
            <button
              v-if="form.startsAt || form.endsAt"
              type="button"
              class="btn btn-ghost btn-sm"
              :disabled="!canEdit"
              @click="clearDates"
            >
              Clear dates
            </button>
          </div>
        </section>

        <!-- Effects -->
        <section class="space-y-4 rounded-lg bg-white p-6 shadow dark:bg-gray-800">
          <h2 class="text-lg font-semibold text-gray-900 dark:text-white">Effects</h2>
          <p v-if="errors.effects" role="alert" class="text-sm text-red-700 dark:text-red-400">
            {{ errors.effects }}
          </p>

          <AdminFormAdminSwitch
            id="seasonal-snow"
            v-model="form.effects.snow.enabled"
            label="Falling snow"
            description="Light snow over the page. Never shown to visitors whose device asks for less motion, and visitors can turn it off."
            :disabled="!canEdit"
          />
          <fieldset v-if="form.effects.snow.enabled" class="ml-14 space-y-2">
            <legend class="text-sm font-medium text-gray-700 dark:text-gray-300">
              Where the snow falls
            </legend>
            <label
              v-for="option in SNOW_PAGE_OPTIONS"
              :key="option.value"
              class="flex items-center gap-2 text-sm text-gray-800 dark:text-gray-200"
            >
              <input
                v-model="form.effects.snow.pages"
                type="radio"
                name="seasonal-snow-pages"
                :value="option.value"
                :disabled="!canEdit"
              />
              {{ option.label }}
            </label>
          </fieldset>

          <AdminFormAdminSwitch
            id="seasonal-lights"
            v-model="form.effects.lights.enabled"
            label="String lights"
            description="Slowly glowing bulbs along the bottom of the green bar at the top of every page."
            :disabled="!canEdit"
          />

          <AdminFormAdminSwitch
            id="seasonal-greeting"
            v-model="form.effects.greeting.enabled"
            label="Greeting"
            description="A short line of text in the green bar at the top of every page."
            :disabled="!canEdit"
          />
          <div v-if="form.effects.greeting.enabled" class="ml-14 space-y-4">
            <AdminFormAdminInput
              v-model="greetingEn"
              label="Greeting (English)"
              required
              :hint="`${greetingEn.length}/${SEASONAL_GREETING_MAX_LENGTH}`"
              :error="errors.greetingEn"
              :disabled="!canEdit"
            />
            <AdminFormAdminInput
              v-model="greetingAk"
              label="Greeting (Akan)"
              help-text="Optional. Pages in Akan show the English greeting while this is empty."
              :hint="`${greetingAk.length}/${SEASONAL_GREETING_MAX_LENGTH}`"
              :error="errors.greetingAk"
              :disabled="!canEdit"
            />
            <AdminFormAdminInput
              v-model="greetingLinkUrl"
              label="Link (optional)"
              help-text="A page on this site (e.g. /media/news/…) or a full web address. If you add a link, make the greeting say where it leads, e.g. “Read the Auditor-General’s Christmas message”."
              :error="errors.greetingLinkUrl"
              :disabled="!canEdit"
            />
          </div>
        </section>
      </div>

      <aside class="space-y-6">
        <!-- Preview: the public site's own components, with the form's values -->
        <section
          class="space-y-3 rounded-lg bg-white p-6 shadow dark:bg-gray-800"
          aria-labelledby="seasonal-preview-heading"
        >
          <h2
            id="seasonal-preview-heading"
            class="text-lg font-semibold text-gray-900 dark:text-white"
          >
            Preview
          </h2>
          <p class="text-sm text-gray-600 dark:text-gray-400">
            The decorations as set above, unsaved changes included.
          </p>
          <div class="overflow-hidden rounded-md border border-gray-200 dark:border-gray-700">
            <div
              class="relative flex min-h-[2.25rem] items-center justify-center bg-primary px-3 py-2 text-sm text-white"
            >
              <SeasonalGreeting
                v-if="form.effects.greeting.enabled && greetingEn"
                :text="greetingEn"
              />
              <SeasonalLights v-if="form.effects.lights.enabled" :animated="previewMotion" />
            </div>
            <div class="relative h-48 bg-white dark:bg-gray-900">
              <SeasonalSnowfall v-if="form.effects.snow.enabled && previewMotion" contained />
            </div>
          </div>
          <AdminFormAdminSwitch
            id="seasonal-preview-motion"
            v-model="previewMotion"
            label="Animate the preview"
          />
        </section>

        <div class="space-y-2">
          <button
            type="submit"
            class="btn btn-primary w-full"
            :disabled="!canEdit || saving || !hasChanges"
          >
            {{ saving ? 'Saving…' : 'Save' }}
          </button>
          <p v-if="!canEdit" class="text-sm text-gray-600 dark:text-gray-400">
            You can view these settings but not change them.
          </p>
        </div>
      </aside>
    </form>
  </div>
</template>

<script setup lang="ts">
  import type { AdminSeasonalTheme } from '~/types/admin'
  import {
    SEASONAL_GREETING_MAX_LENGTH,
    SEASONAL_THEMES,
    SEASONAL_THEME_KEYS,
    defaultSeasonalThemeSettings,
    isSeasonalThemeKey,
    seasonDates,
    seasonalThemeStatus,
    type SeasonalThemeSettings
  } from '~/utils/seasonalTheme'

  definePageMeta({ layout: 'admin' })
  useHead({ title: 'Seasonal Theme' })

  const { get, put } = useAdminApi()
  const { hasPermission } = useAdminAuth()
  const toast = useToast()
  const canEdit = computed(() => hasPermission('update'))

  const SNOW_PAGE_OPTIONS = [
    { value: 'home', label: 'Home page only' },
    { value: 'all', label: 'Every page' }
  ] as const
  const themeOptions = SEASONAL_THEME_KEYS.map((key) => ({
    value: key,
    label: SEASONAL_THEMES[key].label
  }))

  const loading = ref(true)
  const saving = ref(false)
  const errors = ref<Record<string, string>>({})
  const previewMotion = ref(true)
  const form = reactive<SeasonalThemeSettings>(defaultSeasonalThemeSettings())
  /** What visitors see now: the saved settings (null before the first save). */
  const saved = ref<SeasonalThemeSettings | null>(null)

  const { hasChanges, markSaved } = useUnsavedChanges(() => ({ ...form }))

  /** Text fields edited as strings; empty is stored as null. */
  function textField(key: 'greetingEn' | 'greetingAk' | 'greetingLinkUrl') {
    return computed({
      get: () => form[key] ?? '',
      set: (value: string | number) => {
        form[key] = String(value)
      }
    })
  }
  const greetingEn = textField('greetingEn')
  const greetingAk = textField('greetingAk')
  const greetingLinkUrl = textField('greetingLinkUrl')

  /** The select hands back a string; only known theme keys are taken. */
  const themeKey = computed({
    get: () => form.theme,
    set: (value: string | number) => {
      if (isSeasonalThemeKey(value)) form.theme = value
    }
  })

  // ── Status (re-checked as time passes, so "Scheduled" turns into "Live") ──
  const now = useNow({ interval: 30_000 })
  const gmt = new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'UTC'
  })
  const atGmt = (iso: string) => `${gmt.format(new Date(iso))} GMT`

  const statusText = computed(() => {
    const current = saved.value
    if (!current) return 'Off — visitors see no decorations.'
    switch (seasonalThemeStatus(current, now.value)) {
      case 'scheduled':
        return `Scheduled — the decorations go up on ${atGmt(current.startsAt as string)}.`
      case 'live':
        return current.endsAt
          ? `Live — showing until ${atGmt(current.endsAt)}.`
          : 'Live — showing until switched off.'
      case 'ended':
        return 'Ended — the end date has passed, so visitors see no decorations.'
      default:
        return 'Off — visitors see no decorations.'
    }
  })
  const noEndWarning = computed(() => form.isEnabled && !form.endsAt)

  // ── Dates ──
  const presetLabel = computed(() => SEASONAL_THEMES[form.theme].label)
  const dayMonth = new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC'
  })
  const seasonLabel = computed(() => {
    const { startsAt, endsAt } = seasonDates(form.theme)
    // The end is exclusive: name the last whole day.
    return `${dayMonth.format(new Date(startsAt))} – ${dayMonth.format(new Date(Date.parse(endsAt) - 1))}`
  })

  function fillSeasonDates() {
    Object.assign(form, seasonDates(form.theme))
  }

  function clearDates() {
    form.startsAt = null
    form.endsAt = null
  }

  // ── Load and save ──
  function apply(data: AdminSeasonalTheme) {
    Object.assign(form, JSON.parse(JSON.stringify(data.settings)) as SeasonalThemeSettings)
    saved.value = data.isStored ? (JSON.parse(JSON.stringify(data.settings)) as SeasonalThemeSettings) : null
    markSaved()
  }

  onMounted(async () => {
    try {
      apply(await get<AdminSeasonalTheme>('seasonal-theme'))
    } catch {
      toast.error('The seasonal theme could not be loaded. Try again shortly.')
    } finally {
      loading.value = false
    }
  })

  async function save() {
    if (!canEdit.value) return
    errors.value = {}
    saving.value = true
    try {
      apply(
        await put<AdminSeasonalTheme>('seasonal-theme', {
          ...form,
          startsAt: form.startsAt || null,
          endsAt: form.endsAt || null
        })
      )
      toast.success('Saved. Visitors see the change within about 30 seconds.')
    } catch (error) {
      const fetchError = error as {
        data?: { data?: { errors?: Record<string, string> }; errors?: Record<string, string> }
      }
      const fieldErrors = fetchError.data?.data?.errors || fetchError.data?.errors
      if (fieldErrors && Object.keys(fieldErrors).length > 0) {
        errors.value = fieldErrors
        toast.error('Please correct the highlighted fields.')
      } else {
        toast.error('The seasonal theme could not be saved. Try again shortly.')
      }
    } finally {
      saving.value = false
    }
  }
</script>
```

- [ ] **Step 5: Try it in the browser** (`npm run dev`, signed in as an editor with the Content area):
  - **The page and its permissions:** it appears under Content; it loads the defaults before the first save; a viewer gets a read-only form.
  - **Schedule fill:** "Use Christmas season dates" fills 15 Dec 2026 00:00 – 7 Jan 2027 00:00, and the button reads "(15 Dec – 6 Jan)".
  - **Validation:** clearing the English greeting with the greeting on is refused next to the field.
  - **Saving:** a save shows "Scheduled — …", and the audit log has a `seasonal_theme` entry.
  - **Preview:** it follows unsaved changes and stops when "Animate the preview" is off.

- [ ] **Step 6: Typecheck, lint and commit**

```bash
npm run typecheck
npm run lint
git add pages/admin/seasonal-theme components/admin/layout/AdminSidebar.vue composables/useAdminAuth.ts tests/unit/composables/adminPageModules.test.ts
git commit -m "feat(seasonal): add the Seasonal Theme admin page"
```

---

## Task 13: End-to-end tests

**Files:**
- Create: `ghana-audit-service/tests/e2e/seasonal-theme.spec.ts`

- [ ] **Step 1: Write the spec**

```typescript
import { test, expect, type Page } from '@playwright/test'

/**
 * The seasonal theme on the public site. /api/seasonal-theme is answered here,
 * so no database or admin set-up is needed; everything else is the real app.
 */
const LIVE = {
  theme: {
    key: 'christmas',
    season: 'christmas-2026',
    endsAt: null,
    snow: { pages: 'home' },
    lights: true,
    greeting: { en: "Season's Greetings from the Ghana Audit Service", ak: null, linkUrl: null }
  }
}
const GREETING = LIVE.theme.greeting.en

// Substring in every Chromium CSP-violation console message (as in csp.spec.ts).
const CSP_VIOLATION = /content security policy/i

async function withTheme(page: Page, body: unknown = LIVE) {
  await page.route('**/api/seasonal-theme', (route) => route.fulfill({ json: body }))
}

test.describe('Seasonal theme', () => {
  test('shows the snow, the lights, the greeting and a pressed "Festive effects" button', async ({
    page
  }) => {
    await withTheme(page)
    await page.goto('/')
    await expect(page.getByText(GREETING)).toBeVisible()
    await expect(page.getByTestId('seasonal-snow')).toBeAttached()
    await expect(page.getByTestId('seasonal-lights')).toBeAttached()
    await expect(page.getByRole('button', { name: 'Festive effects' })).toHaveAttribute(
      'aria-pressed',
      'true'
    )
  })

  test('snow on the home page only, by default', async ({ page }) => {
    await withTheme(page)
    await page.goto('/reports')
    await expect(page.getByText(GREETING)).toBeVisible()
    await expect(page.getByTestId('seasonal-snow')).toHaveCount(0)
  })

  test('no snow, and still lights, when the device prefers reduced motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await withTheme(page)
    await page.goto('/')
    await expect(page.getByText(GREETING)).toBeVisible()
    await expect(page.getByTestId('seasonal-snow')).toHaveCount(0)
    await expect(page.getByTestId('seasonal-lights')).not.toHaveClass(/seasonal-lights--animated/)
  })

  test('"Festive effects" turns the decorations off for the season', async ({ page }) => {
    await withTheme(page)
    await page.goto('/')
    const toggle = page.getByRole('button', { name: 'Festive effects' })
    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-pressed', 'false')
    await expect(page.getByTestId('seasonal-snow')).toHaveCount(0)
    await expect(page.getByTestId('seasonal-lights')).toHaveCount(0)

    await page.reload()
    await expect(page.getByText(GREETING)).toBeVisible()
    await expect(page.getByRole('button', { name: 'Festive effects' })).toHaveAttribute(
      'aria-pressed',
      'false'
    )
    await expect(page.getByTestId('seasonal-snow')).toHaveCount(0)
  })

  test('nothing at all when no theme is live', async ({ page }) => {
    await withTheme(page, { theme: null })
    const answered = page.waitForResponse('**/api/seasonal-theme')
    await page.goto('/')
    await answered
    await expect(page.getByRole('button', { name: 'Festive effects' })).toHaveCount(0)
    await expect(page.getByTestId('seasonal-snow')).toHaveCount(0)
    await expect(page.getByTestId('seasonal-lights')).toHaveCount(0)
  })

  test('no Content-Security-Policy violations with the effects on', async ({ page }) => {
    const violations: string[] = []
    page.on('console', (message) => {
      if (CSP_VIOLATION.test(message.text())) violations.push(message.text())
    })
    await withTheme(page)
    await page.goto('/')
    await expect(page.getByTestId('seasonal-snow')).toBeAttached()
    expect(violations).toEqual([])
  })
})
```

- [ ] **Step 2: Run it** against a production build, as CI does:

```bash
npm run build
PLAYWRIGHT_WEB_SERVER="node .output/server/index.mjs" npx playwright test tests/e2e/seasonal-theme.spec.ts --project=chromium --trace off
```

Expected: PASS. Then run all projects once (`--project` omitted), which includes WebKit (no `requestIdleCallback`) and Mobile Chrome (a coarse pointer, so the low-power flake count).

- [ ] **Step 3: Commit**

```bash
git add tests/e2e/seasonal-theme.spec.ts
git commit -m "test(seasonal): cover the seasonal theme end to end"
```

---

## Task 14: Documentation

**Files:**
- Modify: `ghana-audit-service/CLAUDE.md`, `CLAUDE.md` (repo root), `ghana-audit-service/pages/accessibility.vue`

- [ ] **Step 1: Inner `ghana-audit-service/CLAUDE.md`** — add a bullet to the directory map, after "Site pop-ups":

```markdown
- **Seasonal theme** — festive decorations on the public site for a set period (Christmas for now), managed at `/admin/seasonal-theme` (`content` module; singleton table `seasonal_theme`, schema `server/database/schema/seasonal-theme.ts`; presets, the schedule rule, season dates and key, and the greeting fallback in `utils/seasonalTheme.ts`, shared by server and client). Three effects, each with its own switch: falling snow (`components/seasonal/Snowfall.vue`, a canvas over the page, home page only or every page; the numbers are in `utils/snowfall.ts`), string lights along the bottom edge of the green top bar (`Lights.vue`) and a one-line greeting there (`Greeting.vue`; English required, Akan optional). Like pop-ups it is read in the browser after load (`<SeasonalEffects />` in `layouts/default.vue` → `useSeasonalTheme()` → `GET /api/seasonal-theme`, cached 30 s per pod; the API never fails and returns `{ theme: null }` unless live), so a change shows within ~30 s on the next page load. Live = switched on and now within [start, end) GMT — the pop-ups' rule (`seasonalThemeStatus()` delegates to `getPopupStatus()`). Visitors get a "Festive effects" button in the top bar (`EffectsToggle.vue`, `aria-pressed` — the WCAG 2.2.2 control; the choice is kept per season in localStorage). Snow never shows with prefers-reduced-motion or Data Saver (the global reduced-motion CSS rule doesn't reach a canvas, so `useSeasonalTheme` checks), and high-contrast or forced-colours mode gets no decorations. The top bar's greeting/button slot is always rendered, so nothing moves when they arrive — keep it that way. CitizensEye pages neither request nor show the theme (`seasonalThemeExcluded()`, kept in step with `ANONYMIZED_IP_ROUTE_PREFIXES` by a test). A new theme is a key and a preset in `utils/seasonalTheme.ts`, with no migration (`theme` is a varchar, `effects` is JSON). Don't decorate the logo or the coat of arms.
```

- [ ] **Step 2: Root `CLAUDE.md`** — add a section under "Architecture (cross-cutting)", after "Audit Service apps":

```markdown
### Seasonal theme

Festive decorations (Christmas for now: falling snow, string lights along the top bar and a one-line greeting) are switched on, scheduled and switched off at `/admin/seasonal-theme` (singleton table `seasonal_theme`). Like pop-ups, the theme is read in the browser after load (`GET /api/seasonal-theme`, 30 s cache), so cached pages need no change and edits show within ~30 s. Visitors can turn the decorations off ("Festive effects" in the top bar). Snow never runs for reduced-motion or Data Saver visitors, and CitizensEye pages never load the theme. Details in the inner CLAUDE.md, "Seasonal theme".
```

- [ ] **Step 3: Accessibility statement** — in `pages/accessibility.vue`, under "Visual Design", after the line about flashes:

```html
            <li>
              Seasonal decorations, such as falling snow, can be turned off with the “Festive
              effects” button at the top of every page, and never move if your device is set to
              reduce motion
            </li>
```

- [ ] **Step 4: Commit**

```bash
git add CLAUDE.md ../CLAUDE.md pages/accessibility.vue
git commit -m "docs(seasonal): document the seasonal theme"
```

---

## Task 15: Quality gate, staging and release

- [ ] **Step 1: Run the full quality gate** (all four must pass before a PR)

```bash
npm run test:run && npm run lint && npm run format:check && npm run typecheck
```

- [ ] **Step 2: Open the PR.** Use the repository's PR template and mention:
  - the `0023` migration;
  - that the site looks unchanged until an admin switches the theme on;
  - the Akan strings, if they are still to come.

- [ ] **Step 3: Staging (test.audit.gov.gh, after the merge to `main` deploys):**
  - **Switching on:** enable the theme with a start a few minutes ahead. It switches on by itself within about 30 s of the start.
  - **Phones:** a real low-end Android, plus Chrome DevTools at 4× CPU throttling. Scrolling stays smooth and nothing jumps when the decorations arrive.
  - **Screen reader** (NVDA or VoiceOver): only the greeting and "Festive effects, toggle button, pressed" are announced.
  - **Display modes:** light, dark, the site's high contrast and Windows high contrast.
  - **Pages to check:** the PDF reader's full-screen mode, the search palette and the pop-up all cover the snow.
  - **CitizensEye:** `/citizenseye` makes no `/api/seasonal-theme` request (DevTools → Network).
  - **Finally:** switch the theme off again.

- [ ] **Step 4: Production.** Promote the SHA with `deploy-production.yml`, aiming for about 11 December. Then, at `/admin/seasonal-theme`:
  - Press "Use Christmas season dates" (15 Dec 2026 00:00 → 7 Jan 2027 00:00 GMT).
  - Check the greeting and switch the theme on.
  - Save, and check that the status reads "Scheduled — the decorations go up on 15 Dec 2026, 00:00 GMT."

---

## Self-review notes

**How the spec maps to the tasks:**

| Spec section | Task |
|---|---|
| Data model (§1) | 4 |
| Shared rules (§2) | 2 |
| Public API (§3) | 7 |
| Admin API (§4) | 8 |
| Loading (§5) | 9, 10, 11 |
| What visitors see (§6) | 9 |
| Snow (§7) | 3, 10 |
| Lights (§8) | 10 |
| Greeting (§9) | 10 |
| Header placement (§10) | 11 |
| Visitor control (§11) | 10, 11 |
| Admin page (§12) | 12 |
| Interface text (§13) | 11 |
| Accessibility checklist | 10–13 |
| Testing plan | every task |
| Rollout | 15 |

**Checked while writing this plan:**
- VueUse 12.8.2's `useRafFn` takes `fpsLimit`.
- `heroicons:sparkles` is in `@iconify-json/heroicons` 1.2.3.
- `useToast()` has `error`.
- `UiLoadingSpinner` exists (`components/ui/LoadingSpinner.vue`).
- `deploy-production.yml` exists.
- `server/utils/validation.ts` doesn't import the database.

**Points to confirm while implementing:**
- That drizzle-kit's generated SQL matches Task 4, Step 3.
- The Akan wording of the three interface strings.

**Deliberately not here:**
- Confetti or other themes.
- Pre-scheduling several occasions.
- The existing raw-IP logging of `/api/announcement` and `/api/i18n/languages` from CitizensEye pages (spec, constraint 10).

## Implementation notes (2026-12-01)

Built on `ccr-d6741913-nkjade` by a coordinating session and three sub-sessions:

| Work | Plan tasks | Branch |
|---|---|---|
| Foundation (coordinator) | 2, 3, 6 Step 1 | `ccr-d6741913-nkjade` |
| Backend | 4–8 | `ccr-d6741913-nkjade-backend` |
| Public decorations | 9–11, 13 | `ccr-d6741913-nkjade-public-ui` |
| Admin page | 12 | `ccr-d6741913-nkjade-admin-ui` |

The coordinator then did Task 14 on `ccr-d6741913-nkjade`.

**Departures from the code above:**
- **`seasonalThemeStore.test.ts`:** the fake driver answers writes (method `execute`) with `[{ insertId: 1, affectedRows: 1 }]`, because Drizzle's mysql-proxy reads `rows[0].insertId` after an insert.
- **`tests/unit/components/common/SiteContactLinks.test.ts`:** stubs `useSeasonalTheme` (everything off), because `AppHeader` now calls it.
- **`.github/workflows/ci.yml`:** the e2e job's spec list includes `seasonal-theme.spec.ts`. CI runs only the specs it names.
- **`tests/unit/components/admin/seasonalThemePage.test.ts`** (new, 8 tests) mounts the real admin page.
- **Type files** use relative imports (`../utils/seasonalTheme`), like their neighbours.

**Still open at merge time:**
- `npm run db:apply` hasn't been run against a real MySQL.
- The `ak.json` strings are still to be supplied.
- The browser checks in Task 11 Step 6 and Task 12 Step 5 are for staging.
- The e2e "no CSP violations" test fails without a database: images that fail to load trip the CSP on NuxtImg's inline `onerror`. `csp.spec.ts` asserts the same thing on `/`, so both behave alike in CI.
