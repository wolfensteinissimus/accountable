import { test as base, expect, type Page } from '@playwright/test'
import { E2E_NOON } from './today'

/**
 * Every spec imports `test` from here. The page fails the test on any console error or
 * warning, any uncaught page error, and any request that leaves localhost (R3, R6); the stand-in for
 * Supabase Auth is on 127.0.0.1, so signing in passes. The page starts signed in as Alex (auth.setup.ts). Its clock
 * is fixed to the same day as the backend's (see today.ts).
 */
export const test = base.extend<{ page: Page; allowConsole: RegExp | RegExp[] }>({
  /**
   * Console messages a test expects, such as the browser's own line for a 404 it asks for: one
   * RegExp, or a list of one. Playwright reads a list of two RegExps as `[value, options]` and drops
   * the second, so allow several with one RegExp, such as EXPECTED_400_OR_401.
   */
  allowConsole: [[], { option: true }],
  page: async ({ page, allowConsole }, use) => {
    await page.clock.setFixedTime(E2E_NOON)
    const problems: string[] = []
    page.on('console', (msg) => {
      if (msg.type() !== 'error' && msg.type() !== 'warning') return
      if ([allowConsole].flat().some((re) => re.test(msg.text()))) return
      problems.push(`console ${msg.type()}: ${msg.text()}`)
    })
    page.on('pageerror', (err) => problems.push(`page error: ${err.message}`))
    await page.route(/^(?!https?:\/\/(127\.0\.0\.1|localhost)[:/]).*/, (route) => {
      problems.push(`external request: ${route.request().url()}`)
      return route.abort()
    })
    await use(page)
    expect(problems, 'no console errors, warnings or external requests').toEqual([])
  },
})

export { expect }

/**
 * The browser's own console line for a request that answers 401, for specs that expect one, such
 * as the session ending (R84): `test.use({ allowConsole: EXPECTED_401 })`. A wrong password at
 * the sign-in screen, or renewing an ended session, is a 400 from the stand-in, as from Supabase (R81).
 */
export const EXPECTED_401 = /Failed to load resource: the server responded with a status of 401/
export const EXPECTED_400 = /Failed to load resource: the server responded with a status of 400/
export const EXPECTED_400_OR_401 = /Failed to load resource: the server responded with a status of 40[01]/
