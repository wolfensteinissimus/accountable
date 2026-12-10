import path from 'node:path'
import type { Page } from '@playwright/test'
import { test, expect } from './fixtures'
import { apiGet } from './helpers'

/**
 * Light mode looks exactly as it did before dark mode was added (R9). The baselines in
 * light-screenshots.spec.ts-snapshots/ were taken before any styling changed. This project
 * runs first, on the freshly seeded data, with the backend and the browser on a fixed day.
 */
const options = { stylePath: path.join(__dirname, 'light-screenshots.css'), animations: 'disabled' } as const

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
  await expect(page).toHaveScreenshot('dashboard.png', { ...options, fullPage: true })
})

test('the pipeline', async ({ page }) => {
  await settled(page, '/pipeline')
  await expect(page.locator('.deal-card').first()).toBeVisible()
  await expect(page).toHaveScreenshot('pipeline.png', { ...options, fullPage: true })
})

test('the contacts table', async ({ page }) => {
  await settled(page, '/contacts')
  await expect(page.locator('tbody tr').first()).toBeVisible()
  await expect(page).toHaveScreenshot('contacts.png', { ...options, fullPage: true })
})

test('a deal page', async ({ page }) => {
  const [deal] = await apiGet<{ id: number }[]>(page, '/deals')
  await settled(page, `/deals/${deal.id}`)
  await expect(page).toHaveScreenshot('deal.png', { ...options, fullPage: true })
})

test('the add deal dialog', async ({ page }) => {
  await settled(page, '/deals')
  await page.getByRole('button', { name: 'Add deal' }).first().click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await expect(page).toHaveScreenshot('add-deal-dialog.png', options)
})
