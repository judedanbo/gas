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
    confetti: null,
    bunting: false,
    greeting: { en: "Season's Greetings from the Ghana Audit Service", ak: null, linkUrl: null }
  }
}
const GREETING = LIVE.theme.greeting.en

/** The website launch theme as it starts: the arrival burst, the bunting, a welcome. */
const LAUNCH = {
  theme: {
    key: 'launch',
    season: 'launch-2026',
    endsAt: null,
    snow: null,
    lights: false,
    confetti: { burst: true, continuous: false, pages: 'home' },
    bunting: true,
    greeting: { en: 'Welcome to the new Ghana Audit Service website', ak: null, linkUrl: null }
  }
}
const WELCOME = LAUNCH.theme.greeting.en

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

test.describe('Website launch theme', () => {
  test('has its own "Celebration effects" button and a "New website" label', async ({ page }) => {
    await withTheme(page, LAUNCH)
    await page.goto('/reports')
    await expect(page.getByText(WELCOME)).toBeVisible()
    const badge = page.getByTestId('seasonal-badge')
    await expect(badge).toHaveText('New website')
    await expect(page.getByRole('button', { name: 'Celebration effects' })).toHaveAttribute(
      'aria-pressed',
      'true'
    )
    await expect(page.getByRole('button', { name: 'Festive effects' })).toHaveCount(0)
    // No taller than the 24 px controls beside it, so the bar doesn't grow.
    const box = await badge.boundingBox()
    expect(box?.height).toBeLessThanOrEqual(24)
  })

  test('turning off Christmas does not turn off the launch', async ({ page }) => {
    await withTheme(page)
    await page.goto('/reports')
    await page.getByRole('button', { name: 'Festive effects' }).click()

    await page.unroute('**/api/seasonal-theme')
    await withTheme(page, LAUNCH)
    await page.reload()
    await expect(page.getByRole('button', { name: 'Celebration effects' })).toHaveAttribute(
      'aria-pressed',
      'true'
    )
    await expect(page.getByTestId('seasonal-bunting')).toBeVisible()
  })

  test('plays the arrival burst for a few seconds, under the flag bunting', async ({ page }) => {
    await withTheme(page, LAUNCH)
    await page.goto('/reports')
    await expect(page.getByText(WELCOME)).toBeVisible()
    await expect(page.getByTestId('seasonal-bunting')).toBeVisible()
    await expect(page.getByTestId('seasonal-lights')).toHaveCount(0)
    await expect(page.getByTestId('seasonal-confetti-burst')).toBeAttached()
    // Over within 4.5 s of starting (WCAG 2.2.2's limit is 5 s), then gone.
    await expect(page.getByTestId('seasonal-confetti-burst')).toHaveCount(0, { timeout: 6000 })
  })

  test('plays the burst once per visit', async ({ page }) => {
    await withTheme(page, LAUNCH)
    await page.goto('/')
    await expect(page.getByTestId('seasonal-confetti-burst')).toBeAttached()
    expect(await page.evaluate(() => sessionStorage.getItem('gas-seasonal-burst-shown'))).toBe(
      'launch-2026'
    )

    await page.reload()
    await expect(page.getByTestId('seasonal-bunting')).toBeVisible()
    // The burst would have started as the theme arrived; give its lazy chunk time to show.
    await page.waitForTimeout(1000)
    await expect(page.getByTestId('seasonal-confetti-burst')).toHaveCount(0)
  })

  test('no confetti when the device prefers reduced motion; the still bunting stays', async ({
    page
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await withTheme(page, LAUNCH)
    await page.goto('/')
    await expect(page.getByTestId('seasonal-bunting')).toBeVisible()
    await page.waitForTimeout(1000)
    await expect(page.getByTestId('seasonal-confetti-burst')).toHaveCount(0)
  })

  test('"Celebration effects" takes down the bunting and the confetti, not the welcome', async ({
    page
  }) => {
    await withTheme(page, LAUNCH)
    await page.goto('/')
    await page.getByRole('button', { name: 'Celebration effects' }).click()
    await expect(page.getByTestId('seasonal-bunting')).toHaveCount(0)
    await expect(page.getByTestId('seasonal-confetti-burst')).toHaveCount(0)
    await expect(page.getByText(WELCOME)).toBeVisible()
  })
})
