import type { Page } from '@playwright/test'
import { test, expect } from './fixtures'
import { apiGet } from './helpers'

/**
 * Light mode changes only where the spec says so (R9). The baselines in
 * light-screenshots.spec.ts-snapshots/ are approved by eye whenever a change alters light mode on
 * purpose. This project runs first, on the freshly seeded data, with the backend and the browser
 * on a fixed day. The user menu's button is masked: its initials depend on who's signed in. It's
 * found even when an open dialog hides the rest of the page from screen readers.
 */
function options(page: Page) {
  return {
    animations: 'disabled' as const,
    mask: [page.getByRole('button', { name: /^Your account/, includeHidden: true })],
  }
}

// Recharts measures its axis labels once, when a chart first draws. If the bundled fonts were
// still loading then, a label lands a few pixels off. So every API answer waits until the
// fonts are loaded: by the time data arrives and the charts draw, the fonts are in place.
test.beforeEach(async ({ page }) => {
  await page.route('**/api/**', async (route) => {
    await page.evaluate(() =>
      Promise.all(
        [
          '400 11px "JetBrains Mono"',
          '500 11px "JetBrains Mono"',
          '400 14px "Instrument Sans"',
          '600 14px "Instrument Sans"',
        ].map((f) => document.fonts.load(f)),
      ),
    )
    await route.continue()
  })
})

async function settled(page: Page, path: string) {
  await page.goto(path)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(page.locator('[aria-busy=true]')).toHaveCount(0)
  await page.evaluate(() => document.fonts.ready)
}

test('the dashboard', async ({ page }) => {
  await settled(page, '/')
  await expect(page).toHaveScreenshot('dashboard.png', { ...options(page), fullPage: true })
})

test('the pipeline', async ({ page }) => {
  await settled(page, '/pipeline')
  await expect(page.locator('.deal-card').first()).toBeVisible()
  await expect(page).toHaveScreenshot('pipeline.png', { ...options(page), fullPage: true })
})

test('the contacts table', async ({ page }) => {
  await settled(page, '/contacts')
  await expect(page.locator('tbody tr').first()).toBeVisible()
  await expect(page).toHaveScreenshot('contacts.png', { ...options(page), fullPage: true })
})

test('a deal page', async ({ page }) => {
  const [deal] = await apiGet<{ id: number }[]>(page, '/deals')
  await settled(page, `/deals/${deal.id}`)
  await expect(page).toHaveScreenshot('deal.png', { ...options(page), fullPage: true })
})

test('the add deal dialog', async ({ page }) => {
  await settled(page, '/deals')
  await page.getByRole('button', { name: 'Add deal' }).first().click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await expect(page).toHaveScreenshot('add-deal-dialog.png', options(page))
})
