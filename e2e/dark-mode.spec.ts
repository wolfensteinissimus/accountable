import type { Page } from '@playwright/test'
import { test, expect } from './fixtures'
import { save, uniq } from './helpers'

// The light/dark toggle works across the app and is remembered in the browser (R7, R8).
const LIGHT_BG = 'rgb(240, 244, 245)' // #F0F4F5
const DARK_BG = 'rgb(4, 35, 46)' // #04232E
const BLACK = 'rgb(0, 0, 0)'
const WHITE = 'rgb(255, 255, 255)'

const toggle = (page: Page, to: 'dark' | 'light') => page.getByRole('button', { name: `Switch to ${to} mode` })
const pageBg = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor)
const theme = (page: Page) => page.evaluate(() => document.documentElement.dataset.theme ?? null)
const bgOf = (page: Page, selector: string) =>
  page
    .locator(selector)
    .first()
    .evaluate((el) => getComputedStyle(el).backgroundColor)

test('a first visit is light; the toggle switches the whole page at once (R7, R8)', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.panel').first()).toBeVisible()
  expect(await theme(page)).toBeNull()
  expect(await pageBg(page)).toBe(LIGHT_BG)
  expect(await bgOf(page, '.panel')).toBe(WHITE)
  await expect(toggle(page, 'dark')).toHaveText('Dark')

  // Switch without a reload: the same document turns dark.
  await page.evaluate(() => ((window as unknown as { sameDocument: boolean }).sameDocument = true))
  await toggle(page, 'dark').click()
  expect(await pageBg(page)).toBe(DARK_BG)
  expect(await bgOf(page, '.panel')).toBe(BLACK)
  await expect(toggle(page, 'light')).toHaveText('Light')
  expect(await page.evaluate(() => (window as unknown as { sameDocument?: boolean }).sameDocument)).toBe(true)

  // The dashboard chart redraws in the dark grid color.
  const grid = page.locator('.recharts-cartesian-grid line').first()
  expect(await grid.evaluate((el) => getComputedStyle(el).stroke)).toBe('rgba(205, 216, 219, 0.1)')
})

test('dialogs and toast messages follow dark mode (R7)', async ({ page }) => {
  await page.goto('/organizations')
  await toggle(page, 'dark').click()
  await page.getByRole('button', { name: 'Add organization' }).click()
  const dialog = page.getByRole('dialog')
  expect(await dialog.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(BLACK)
  await page.getByLabel('Name').fill(uniq('Dark Mode Test'))
  await save(page)
  const toast = page.locator('[data-sonner-toast]').first()
  await expect(toast).toBeVisible()
  expect(await toast.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(BLACK)
  expect(await toast.evaluate((el) => getComputedStyle(el).color)).toBe('rgb(205, 216, 219)')
})

test('dark mode is remembered after a reload, from the first paint (R8)', async ({ page }) => {
  await page.goto('/')
  await toggle(page, 'dark').click()

  // With the app's own script held back, only index.html's inline script can make the page
  // dark: it does so before React or any app code (or, in development, any CSS) loads.
  await page.route('**/src/main.tsx', (route) => route.fulfill({ contentType: 'text/javascript', body: 'export {}' }))
  await page.reload()
  expect(await theme(page)).toBe('dark')
  expect(await page.locator('#root').evaluate((el) => el.childElementCount)).toBe(0)
  await page.unroute('**/src/main.tsx')

  // With the app running, it stays dark on reload and on another section.
  await page.reload()
  await expect(toggle(page, 'light')).toBeVisible()
  expect(await pageBg(page)).toBe(DARK_BG)
  await page.getByRole('link', { name: 'Pipeline' }).click()
  // The page title only: the dashboard's "Pipeline" and "Pipeline funnel" headings match too.
  await expect(page.getByRole('heading', { level: 1, name: 'Pipeline', exact: true })).toBeVisible()
  expect(await bgOf(page, '.deal-card')).toBe(BLACK)

  // And switching back to light is remembered too.
  await toggle(page, 'light').click()
  await page.reload()
  await expect(toggle(page, 'dark')).toBeVisible()
  expect(await theme(page)).toBeNull()
  expect(await pageBg(page)).toBe(LIGHT_BG)
})

test('a stored value that is not light or dark means light (R8)', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('accountable-theme', 'purple'))
  await page.goto('/')
  await expect(toggle(page, 'dark')).toBeVisible()
  expect(await theme(page)).toBeNull()
  expect(await pageBg(page)).toBe(LIGHT_BG)
})

test('the toggle is reachable and works by keyboard (§5.6)', async ({ page }) => {
  await page.goto('/')
  await expect(toggle(page, 'dark')).toBeVisible()
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Tab')
    if (await toggle(page, 'dark').evaluate((el) => el === document.activeElement)) break
  }
  await expect(toggle(page, 'dark')).toBeFocused()
  await page.keyboard.press('Enter')
  expect(await theme(page)).toBe('dark')
  await expect(toggle(page, 'light')).toBeFocused()
})

test('the toggle sits at the foot of the rail, and at the right end of the top row below 860 px (§5.3)', async ({
  page,
}) => {
  await page.goto('/')
  const rail = page.getByRole('navigation', { name: 'Main' })
  let r = (await rail.boundingBox())!
  let t = (await toggle(page, 'dark').boundingBox())!
  expect(t.y + t.height).toBeGreaterThan(r.y + r.height - 60)

  await page.setViewportSize({ width: 800, height: 900 })
  r = (await rail.boundingBox())!
  t = (await toggle(page, 'dark').boundingBox())!
  expect(t.y).toBeLessThan(r.y + r.height)
  expect(t.x + t.width).toBeGreaterThan(r.x + r.width - 40)
})
