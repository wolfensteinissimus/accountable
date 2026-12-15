import type { Page } from '@playwright/test'
import { test, expect } from './fixtures'
import { apiPost } from './helpers'

/**
 * The top bar's search (search.md, R90–R94). Each test makes its own records around a word no
 * sample record has, so the results are known, then searches for part of it in the wrong case.
 */

interface Made {
  id: number
  name: string
}

let n = 0
/** A made-up word, unique to this run and this test, mixed case so the search can flip it. */
function word(): string {
  n += 1
  return `Qx${Date.now().toString(36)}k${n}`
}

async function make(page: Page, path: string, data: Record<string, unknown>): Promise<Made> {
  const res = await apiPost(page, path, data)
  expect(res.ok()).toBeTruthy()
  return (await res.json()) as Made
}

const box = (page: Page) => page.getByRole('combobox', { name: 'Search Accountable' })
const results = (page: Page) => page.getByRole('listbox')

/** Flip the case of every letter: "Qx1k" becomes "qX1K". */
const flip = (s: string) => [...s].map((c) => (c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase())).join('')

test('finds an organization, a contact and a deal by part of the name in the wrong case, by mouse', async ({
  page,
}) => {
  const w = word()
  const org = await make(page, '/organizations', { name: `Harbour ${w} Holdings`, industry: 'Shipping' })
  const contact = await make(page, '/contacts', { name: `Rowan ${w}son`, status: 'lead' })
  const deal = await make(page, '/deals', { name: `Pilot ${w} rollout`, value: 15000, stage: 'proposal' })
  await page.goto('/')

  for (const [record, path] of [
    [org, 'organizations'],
    [contact, 'contacts'],
    [deal, 'deals'],
  ] as const) {
    // R90: any part of the name; R91: case and spaces at either end don't matter.
    await box(page).fill(`  ${flip(w)} `)
    await results(page)
      .getByRole('option', { name: new RegExp(record.name) })
      .click()
    await expect(page).toHaveURL(new RegExp(`/${path}/${record.id}$`))
    await expect(page.getByRole('heading', { level: 1 })).toContainText(record.name)
    // R94: the results close and the box is cleared.
    await expect(results(page)).toBeHidden()
    await expect(box(page)).toHaveValue('')
  }
})

test('groups the results and opens them by keyboard', async ({ page }) => {
  const w = word()
  const org = await make(page, '/organizations', { name: `${w} Labs` })
  const contact = await make(page, '/contacts', { name: `Ines ${w}`, status: 'qualified' })
  const deal = await make(page, '/deals', { name: `${w} expansion`, value: 8000, stage: 'new' })
  await page.goto('/')

  // R92: the three groups under their headings, in order.
  await box(page).fill(w.toLowerCase())
  const list = results(page)
  await expect(list.getByRole('option')).toHaveText([
    new RegExp(org.name),
    new RegExp(contact.name),
    new RegExp(deal.name),
  ])
  await expect(list.getByText('Organizations', { exact: true })).toBeVisible()
  await expect(list.getByText('Contacts', { exact: true })).toBeVisible()
  await expect(list.getByText('Deals', { exact: true })).toBeVisible()

  // The first result is highlighted, so Enter opens the best match.
  await box(page).press('Enter')
  await expect(page).toHaveURL(new RegExp(`/organizations/${org.id}$`))
  await expect(box(page)).toHaveValue('')

  // Escape closes the results and keeps the text; the down arrow brings them back.
  await box(page).fill(w.toUpperCase())
  await expect(list.getByRole('option')).toHaveCount(3)
  await box(page).press('Escape')
  await expect(list).toBeHidden()
  await expect(box(page)).toHaveValue(w.toUpperCase())
  await box(page).press('ArrowDown')
  await expect(list.getByRole('option')).toHaveCount(3)

  await box(page).press('ArrowDown')
  await box(page).press('Enter')
  await expect(page).toHaveURL(new RegExp(`/contacts/${contact.id}$`))
  await expect(page.getByRole('heading', { level: 1 })).toContainText(contact.name)

  await box(page).fill(flip(w))
  await expect(list.getByRole('option')).toHaveCount(3)
  await box(page).press('ArrowDown')
  await box(page).press('ArrowDown')
  await box(page).press('Enter')
  await expect(page).toHaveURL(new RegExp(`/deals/${deal.id}$`))
  await expect(page.getByRole('heading', { level: 1 })).toContainText(deal.name)
})

test('"See all in Contacts" opens the contacts table with the same text', async ({ page }) => {
  const w = word()
  for (let i = 1; i <= 6; i++) await make(page, '/contacts', { name: `${w} Person ${i}`, status: 'lead' })
  await page.goto('/')

  const text = w.toLowerCase()
  await box(page).fill(text)
  const list = results(page)
  // R92: 5 per group; R93: and a way to the rest.
  await expect(list.getByRole('option', { name: /Person/ })).toHaveCount(5)
  await list.getByRole('option', { name: 'See all in Contacts' }).click()

  await expect(page).toHaveURL(new RegExp(`/contacts\\?q=${text}$`))
  await expect(page.getByRole('searchbox', { name: 'Search contacts' })).toHaveValue(text)
  await expect(page.getByRole('row').filter({ hasText: w })).toHaveCount(6)
  await expect(box(page)).toHaveValue('')
})
