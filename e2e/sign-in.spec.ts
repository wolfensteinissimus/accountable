import type { Page } from '@playwright/test'
import { STANDIN_PASSWORD } from './auth-standin'
import { EXPECTED_400_OR_401, test, expect } from './fixtures'
import { ALEX, AUTH_URL, SAM, SIGNED_OUT, signInAs } from './helpers'

// Signing in, the session ending and signing out (sign-in.md R80–R85).

const SESSION_ENDED = 'Your session has ended. Sign in again.'
const ADDRESSES = [
  '/',
  '/pipeline',
  '/deals',
  '/deals/1',
  '/contacts',
  '/contacts/1',
  '/organizations',
  '/organizations/1',
]

const signInScreen = (page: Page) => page.getByRole('heading', { level: 1, name: 'Sign in to Accountable' })

async function submit(page: Page, email: string, password: string) {
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(password)
  await page.getByLabel('Password').press('Enter')
}

test.describe('signed out', () => {
  test.use({ storageState: SIGNED_OUT, allowConsole: EXPECTED_400_OR_401 })

  // One test per address, so a slow machine has the whole time limit for each page.
  for (const address of ADDRESSES) {
    test(`${address} shows only the sign-in screen, and keeps the address (R80)`, async ({ page }) => {
      await page.goto(address)
      await expect(signInScreen(page)).toBeVisible()
      await expect(page.getByRole('navigation', { name: 'Main' })).toHaveCount(0)
      await expect(page).toHaveURL(address)
    })
  }

  test('the API answers 401 from the browser without a token (R82)', async ({ page }) => {
    await page.goto('/')
    for (const path of ['/api/meta', '/api/deals']) {
      const status = await page.evaluate(async (p) => (await fetch(p)).status, path)
      expect(status, path).toBe(401)
    }
  })

  test('a wrong password says so and keeps the email; the right one opens the page asked for (R81)', async ({
    page,
  }) => {
    await page.goto('/deals/1')
    await submit(page, ALEX, 'not-the-password')
    await expect(page.getByRole('alert')).toHaveText("That email and password don't match. Check them and try again.")
    await expect(page.getByLabel('Email')).toHaveValue(ALEX)

    await page.getByLabel('Password').fill(STANDIN_PASSWORD)
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible()
    await expect(signInScreen(page)).toHaveCount(0)
    await expect(page).toHaveURL('/deals/1')
  })

  test('a session stays after a reload, and its end shows the sign-in screen with the message (R84)', async ({
    page,
  }) => {
    // Sam, so the session the other specs share isn't the one ended here.
    const email = SAM
    await page.goto('/contacts')
    await submit(page, email, STANDIN_PASSWORD)
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Contacts')

    await page.reload()
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Contacts')
    await expect(signInScreen(page)).toHaveCount(0)

    // End the session in Supabase. The token the API checks still holds until it expires, so
    // make it due for renewal, as an hour later would; the renewal is refused and the session ends.
    // expires_at is 1, not 0 (which supabase-js reads as "never"), and the page's clock is fixed.
    const revoked = await page.request.post(`${AUTH_URL}/__test/revoke`, { data: { email } })
    expect(((await revoked.json()) as { revoked: number }).revoked).toBeGreaterThanOrEqual(1)
    await page.evaluate(() => {
      const key = Object.keys(localStorage).find((k) => /^sb-.*-auth-token$/.test(k))
      if (!key) throw new Error('no saved session')
      const saved = JSON.parse(localStorage.getItem(key)!)
      saved.expires_at = 1
      localStorage.setItem(key, JSON.stringify(saved))
    })
    await page.reload()
    await expect(signInScreen(page)).toBeVisible()
    await expect(page.getByRole('alert')).toHaveText(SESSION_ENDED)
    await expect(page).toHaveURL('/contacts')
  })

  test('signing out in one tab signs out every tab, and the next person sees nothing from before (R85)', async ({
    page,
    context,
  }) => {
    // A session of Alex's own: signing out with the local scope ends only this one, not the
    // session the other specs share.
    await signInAs(page, ALEX)
    const other = await context.newPage()
    await other.goto('/deals')
    await expect(other.getByRole('navigation', { name: 'Main' })).toBeVisible()
    await expect(other.getByRole('button', { name: 'Your account, Alex Rivera' })).toBeVisible()

    await page.getByRole('button', { name: 'Your account, Alex Rivera' }).click()
    await page.getByRole('menuitem', { name: 'Sign out' }).click()
    for (const tab of [page, other]) {
      await expect(signInScreen(tab)).toBeVisible()
      await expect(tab.getByRole('navigation', { name: 'Main' })).toHaveCount(0)
    }

    // Sam signs in where Alex was: the menu is Sam's, with nothing of Alex's kept from before.
    await submit(page, SAM, STANDIN_PASSWORD)
    const menu = page.getByRole('button', { name: 'Your account, Sam Okafor' })
    await expect(menu).toBeVisible()
    await menu.click()
    await expect(page.getByRole('menu')).toContainText(SAM)
    await expect(page.getByRole('menu')).not.toContainText(ALEX)
    await expect(page.getByRole('button', { name: /Alex Rivera/ })).toHaveCount(0)
    await expect(other.getByRole('button', { name: 'Your account, Sam Okafor' })).toBeVisible()
    await other.close()
  })
})
