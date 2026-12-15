import { expect, type APIResponse, type Page } from '@playwright/test'
import path from 'node:path'
import { E2E_AUTH_PORT, STANDIN_PASSWORD, STANDIN_PEOPLE } from './auth-standin'

/** Where the tests' stand-in for Supabase Auth listens; the app's SUPABASE_URL. */
export const AUTH_URL = `http://127.0.0.1:${E2E_AUTH_PORT}`
/** The person the specs are signed in as (auth.setup.ts). */
export const ALEX = 'alex.rivera@example.com'
export const SAM = 'sam.okafor@example.com'
if (!STANDIN_PEOPLE.some((p) => p.email === ALEX)) throw new Error(`The stand-in has no ${ALEX}`)

/** The browser storage saved by auth.setup.ts, which every other project starts from. */
export const SIGNED_IN_AS_ALEX = path.join(__dirname, '.data', 'signed-in-as-alex.json')
/** For `test.use({ storageState: SIGNED_OUT })`: a browser that has never signed in. */
export const SIGNED_OUT = { cookies: [], origins: [] }

let n = 0
/** A name no sample record has, so specs don't trip over each other's data. */
export function uniq(prefix: string): string {
  n += 1
  return `${prefix} ${Date.now().toString(36)}${n}`
}

/** Pick from a searchable select. With no option given, picks the first real choice. */
export async function chooseOption(page: Page, combobox: string, option?: string) {
  await page.getByRole('combobox', { name: combobox }).click()
  if (option) await page.getByPlaceholder('Type to search').fill(option)
  const list = page.getByRole('listbox')
  const choice = option ? list.getByRole('option', { name: option }) : list.getByRole('option', { name: /^(?!No )/ })
  await choice.first().click()
  await expect(page.getByPlaceholder('Type to search')).toBeHidden()
}

export async function search(page: Page, label: string, text: string) {
  await page.getByRole('searchbox', { name: label }).fill(text)
}

export function row(page: Page, text: string) {
  return page.getByRole('row').filter({ hasText: text })
}

export async function save(page: Page) {
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()
}

/** Shows the sign-in screen: forgets any session this browser has, then reloads. */
export async function signedOut(page: Page) {
  await page.goto('/')
  await page.evaluate(() => localStorage.clear())
  await page.reload()
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible()
}

/** Signs in through the screen as one of the stand-in's people, from wherever the page is. */
export async function signInAs(page: Page, email: string) {
  await signedOut(page)
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(STANDIN_PASSWORD)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible()
}

// The API wants a token, which page.request doesn't have: it lives in the page's localStorage. So the
// specs' own API calls sign in to the stand-in directly, as Alex unless they say otherwise. This is
// a session of its own, so signing the page out doesn't end it.
const tokens = new Map<string, { token: string; expiresAt: number }>()

export async function apiToken(email = ALEX): Promise<string> {
  const cached = tokens.get(email)
  if (cached && cached.expiresAt - 60 > Date.now() / 1000) return cached.token
  const res = await fetch(`${AUTH_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: STANDIN_PASSWORD }),
  })
  if (!res.ok) throw new Error(`The stand-in refused to sign in ${email}: ${res.status} ${await res.text()}`)
  const session = (await res.json()) as { access_token: string; expires_at: number }
  tokens.set(email, { token: session.access_token, expiresAt: session.expires_at })
  return session.access_token
}

async function authorization(as?: string) {
  return { Authorization: `Bearer ${await apiToken(as)}` }
}

export async function apiGet<T>(page: Page, path: string, as?: string): Promise<T> {
  const res = await page.request.get(`/api${path}`, { headers: await authorization(as) })
  expect(res.ok()).toBeTruthy()
  return (await res.json()) as T
}

export async function apiPost(page: Page, path: string, data: unknown, as?: string): Promise<APIResponse> {
  return page.request.post(`/api${path}`, { data, headers: await authorization(as) })
}
