import type { Page } from '@playwright/test'
import { test, expect } from './fixtures'
import { SIGNED_OUT, save, uniq } from './helpers'

// The theme is chosen in the user menu: Light, Dark or System, which follows the device. It is
// remembered in the browser and applied before the first paint (R7, R8).
const LIGHT_BG = 'rgb(240, 244, 245)' // #F0F4F5
const DARK_BG = 'rgb(4, 35, 46)' // #04232E
const BLACK = 'rgb(0, 0, 0)'
const WHITE = 'rgb(255, 255, 255)'
const KEY = 'accountable-theme'

const pageBg = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor)
const theme = (page: Page) => page.evaluate(() => document.documentElement.dataset.theme ?? null)
const stored = (page: Page) => page.evaluate((key) => localStorage.getItem(key), KEY)
const bgOf = (page: Page, selector: string) =>
  page
    .locator(selector)
    .first()
    .evaluate((el) => getComputedStyle(el).backgroundColor)

const menuButton = (page: Page) => page.getByRole('button', { name: /^Your account/ })
const choice = (page: Page, name: 'Light' | 'Dark' | 'System') =>
  page.getByRole('menu').getByRole('menuitemradio', { name })

/** Opens the user menu and chooses a theme; the menu stays open afterwards. */
async function choose(page: Page, name: 'Light' | 'Dark' | 'System') {
  if (!(await page.getByRole('menu').isVisible())) await menuButton(page).click()
  await choice(page, name).click()
  await expect(choice(page, name)).toHaveAttribute('aria-checked', 'true')
}

test('with no saved choice the app follows a dark device, and the menu shows System (R8)', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto('/')
  await expect(page.locator('.panel').first()).toBeVisible()
  expect(await stored(page)).toBeNull()
  expect(await theme(page)).toBe('dark')
  expect(await pageBg(page)).toBe(DARK_BG)
  expect(await bgOf(page, '.panel')).toBe(BLACK)

  await menuButton(page).click()
  await expect(choice(page, 'System')).toHaveAttribute('aria-checked', 'true')
  await expect(choice(page, 'Light')).toHaveAttribute('aria-checked', 'false')
  await expect(choice(page, 'Dark')).toHaveAttribute('aria-checked', 'false')
})

test('System follows the device while the app is open, both ways (R7)', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await page.goto('/')
  await expect(page.locator('.panel').first()).toBeVisible()
  expect(await theme(page)).toBeNull()
  expect(await pageBg(page)).toBe(LIGHT_BG)

  // No reload: the same document changes.
  await page.evaluate(() => ((window as unknown as { sameDocument: boolean }).sameDocument = true))
  await page.emulateMedia({ colorScheme: 'dark' })
  await expect.poll(() => theme(page)).toBe('dark')
  expect(await pageBg(page)).toBe(DARK_BG)
  await page.emulateMedia({ colorScheme: 'light' })
  await expect.poll(() => theme(page)).toBeNull()
  expect(await pageBg(page)).toBe(LIGHT_BG)
  expect(await page.evaluate(() => (window as unknown as { sameDocument?: boolean }).sameDocument)).toBe(true)
})

test('Light and Dark apply at once, keep the menu open and ignore the device (R7)', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await page.goto('/')
  await expect(page.locator('.panel').first()).toBeVisible()
  expect(await bgOf(page, '.panel')).toBe(WHITE)

  await page.evaluate(() => ((window as unknown as { sameDocument: boolean }).sameDocument = true))
  await choose(page, 'Dark')
  await expect(page.getByRole('menu')).toBeVisible()
  expect(await theme(page)).toBe('dark')
  expect(await pageBg(page)).toBe(DARK_BG)
  expect(await bgOf(page, '.panel')).toBe(BLACK)
  expect(await stored(page)).toBe('dark')
  expect(await page.evaluate(() => (window as unknown as { sameDocument?: boolean }).sameDocument)).toBe(true)

  // The dashboard chart redraws in the dark grid color.
  const grid = page.locator('.recharts-cartesian-grid line').first()
  expect(await grid.evaluate((el) => getComputedStyle(el).stroke)).toBe('rgba(205, 216, 219, 0.1)')

  // The device no longer matters.
  await page.emulateMedia({ colorScheme: 'light' })
  expect(await theme(page)).toBe('dark')
  await choose(page, 'Light')
  await page.emulateMedia({ colorScheme: 'dark' })
  expect(await theme(page)).toBeNull()
  expect(await pageBg(page)).toBe(LIGHT_BG)
  expect(await stored(page)).toBe('light')
})

test('Dark is remembered after a reload, from the first paint (R8)', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await page.goto('/')
  await choose(page, 'Dark')

  // With the app's own script held back, only index.html's inline script can make the page
  // dark: it does so before React or any app code (or, in development, any CSS) loads.
  await page.route('**/src/main.tsx', (route) => route.fulfill({ contentType: 'text/javascript', body: 'export {}' }))
  await page.reload()
  expect(await theme(page)).toBe('dark')
  expect(await page.locator('#root').evaluate((el) => el.childElementCount)).toBe(0)
  await page.unroute('**/src/main.tsx')

  // With the app running, it stays dark on reload and on another section, with Dark checked.
  await page.reload()
  await expect(menuButton(page)).toBeVisible()
  expect(await pageBg(page)).toBe(DARK_BG)
  await page.getByRole('link', { name: 'Pipeline' }).click()
  // The page title only: the dashboard's "Pipeline" and "Pipeline funnel" headings match too.
  await expect(page.getByRole('heading', { level: 1, name: 'Pipeline', exact: true })).toBeVisible()
  expect(await bgOf(page, '.deal-card')).toBe(BLACK)
  await menuButton(page).click()
  await expect(choice(page, 'Dark')).toHaveAttribute('aria-checked', 'true')

  // And going back to System on a light device is remembered too.
  await choose(page, 'System')
  await page.reload()
  await expect(menuButton(page)).toBeVisible()
  expect(await stored(page)).toBe('system')
  expect(await theme(page)).toBeNull()
  expect(await pageBg(page)).toBe(LIGHT_BG)
})

test('a light choice saved before System existed is kept on a dark device (R8)', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.addInitScript((key) => localStorage.setItem(key, 'light'), KEY)
  await page.goto('/')
  await expect(menuButton(page)).toBeVisible()
  expect(await theme(page)).toBeNull()
  expect(await pageBg(page)).toBe(LIGHT_BG)
  await menuButton(page).click()
  await expect(choice(page, 'Light')).toHaveAttribute('aria-checked', 'true')
})

test('a stored value that is not recognised means System (R8)', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.addInitScript((key) => localStorage.setItem(key, 'purple'), KEY)
  await page.goto('/')
  await expect(menuButton(page)).toBeVisible()
  expect(await theme(page)).toBe('dark')
  await menuButton(page).click()
  await expect(choice(page, 'System')).toHaveAttribute('aria-checked', 'true')
})

test('dialogs, menus and toast messages follow dark mode (R7)', async ({ page }) => {
  await page.goto('/organizations')
  await choose(page, 'Dark')
  expect(await bgOf(page, '[role="menu"]')).toBe(BLACK)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('menu')).toBeHidden()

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

test('the menu works by keyboard (sign-in.md §5.5)', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await page.goto('/')
  await expect(menuButton(page)).toBeVisible()
  await menuButton(page).focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('menu')).toBeVisible()
  await expect(choice(page, 'Light')).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(choice(page, 'Dark')).toBeFocused()
  await page.keyboard.press('Enter')
  expect(await theme(page)).toBe('dark')
  await expect(page.getByRole('menu')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('menu')).toBeHidden()
  await expect(menuButton(page)).toBeFocused()
})

test.describe('signed out', () => {
  test.use({ storageState: SIGNED_OUT })

  test('the sign-in screen follows the theme (R8, sign-in.md §5.5)', async ({ page }) => {
    const heading = page.getByRole('heading', { level: 1, name: 'Sign in to Accountable' })

    // System on a dark device.
    await page.emulateMedia({ colorScheme: 'dark' })
    await page.goto('/')
    await expect(heading).toBeVisible()
    expect(await theme(page)).toBe('dark')
    expect(await pageBg(page)).toBe(DARK_BG)
    await expect(menuButton(page)).toHaveCount(0)

    // A saved Dark on a light device.
    await page.emulateMedia({ colorScheme: 'light' })
    await expect.poll(() => theme(page)).toBeNull()
    await page.evaluate((key) => localStorage.setItem(key, 'dark'), KEY)
    await page.reload()
    await expect(heading).toBeVisible()
    expect(await theme(page)).toBe('dark')
    expect(await pageBg(page)).toBe(DARK_BG)
  })
})
