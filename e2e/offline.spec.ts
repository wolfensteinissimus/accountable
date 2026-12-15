import { test, expect } from './fixtures'
import { ALEX, AUTH_URL, SIGNED_OUT, signInAs } from './helpers'

// The fixture aborts and reports any request that leaves localhost, so every page here is loaded
// with the outside world blocked (R3). The stand-in for Supabase Auth is in Supabase's place.
const isLocal = (url: string) => /^https?:\/\/(127\.0\.0\.1|localhost)[:/]/.test(url) || url.startsWith('data:')
for (const path of ['/', '/pipeline', '/deals', '/contacts', '/organizations']) {
  test(`${path} loads with only local requests`, async ({ page }) => {
    const remote: string[] = []
    page.on('request', (r) => {
      if (!isLocal(r.url())) remote.push(r.url())
    })
    await page.goto(path)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await page.waitForLoadState('networkidle')
    expect(remote).toEqual([])
  })
}

test.describe('signed out', () => {
  test.use({ storageState: SIGNED_OUT })

  test('signing in talks only to the stand-in for Supabase Auth on 127.0.0.1', async ({ page }) => {
    const requests: string[] = []
    page.on('request', (r) => requests.push(r.url()))
    await signInAs(page, ALEX)
    await page.waitForLoadState('networkidle')
    expect(requests.filter((url) => !isLocal(url))).toEqual([])
    expect(requests).toContain(`${AUTH_URL}/auth/v1/token?grant_type=password`)
  })
})

test('the brand fonts are bundled and in use (R3, BRAND)', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByTestId('kpi-open-pipeline')).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  const fonts = await page.evaluate(() => ({
    body: getComputedStyle(document.body).fontFamily,
    kpi: getComputedStyle(document.querySelector('[data-testid=kpi-open-pipeline]')!).fontFamily,
    loaded: [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replace(/"/g, '')),
  }))
  expect(fonts.body).toContain('Instrument Sans')
  expect(fonts.kpi).toContain('JetBrains Mono')
  expect(fonts.loaded).toEqual(expect.arrayContaining(['Instrument Sans', 'JetBrains Mono']))
})
