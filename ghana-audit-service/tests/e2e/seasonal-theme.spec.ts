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
