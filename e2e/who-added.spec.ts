import type { Page } from '@playwright/test'
import { test, expect } from './fixtures'
import { ALEX, SAM, apiGet, row, save, search, signInAs, uniq } from './helpers'

/** "12 Mar 2026": the date after a name, whatever day the record was added. */
const DATE = String.raw`\d{1,2} [A-Z][a-z]{2} \d{4}`

function details(page: Page) {
  return page.getByRole('region', { name: 'Details' })
}

async function expectAddedBy(page: Page, name: string) {
  await expect(details(page)).toContainText(new RegExp(`Added by ${name}, ${DATE}`))
}

test('who added and last changed each record is shown on its page, timeline and the dashboard (R88, R89)', async ({
  page,
}) => {
  await signInAs(page, ALEX)

  // An organization added by Alex, not changed since.
  const orgName = uniq('Who Added Org')
  await page.goto('/organizations')
  await page.getByRole('button', { name: 'Add organization' }).click()
  await page.getByLabel('Name').fill(orgName)
  await save(page)
  await search(page, 'Search organizations', orgName)
  // Table rows open their record when clicked (R13); they hold no links.
  await row(page, orgName).getByRole('cell').first().click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(orgName)
  await expectAddedBy(page, 'Alex Rivera')
  await expect(details(page)).not.toContainText('Last changed')

  // A contact at it.
  const contactName = uniq('Who Added Person')
  await page.getByRole('button', { name: 'Add contact' }).click()
  await page.getByRole('dialog').getByLabel('Name').fill(contactName)
  await save(page)
  await page.getByRole('region', { name: 'Contacts' }).getByRole('link', { name: contactName }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(contactName)
  await expectAddedBy(page, 'Alex Rivera')

  // A deal with them, and an activity on it.
  const dealName = uniq('Who Added Deal')
  await page.getByRole('button', { name: 'Add deal' }).click()
  await page.getByRole('dialog').getByLabel('Name').fill(dealName)
  await page.getByRole('dialog').getByLabel('Value (USD)').fill('12000')
  await save(page)
  await page.getByRole('region', { name: 'Deals' }).getByRole('link', { name: dealName }).first().click()
  await expect(page.getByRole('heading', { level: 1 })).toContainText(dealName)
  await expectAddedBy(page, 'Alex Rivera')
  const dealUrl = page.url()

  const note = uniq('Who added this note')
  await page.getByRole('button', { name: 'Log activity' }).first().click()
  const dialog = page.getByRole('dialog')
  await dialog.getByText('Note', { exact: true }).click()
  await dialog.getByLabel(/What happened/).fill(note)
  await dialog.getByRole('button', { name: 'Log activity' }).click()
  await expect(dialog).toBeHidden()
  const entry = page.getByRole('list', { name: 'Timeline' }).getByRole('listitem').filter({ hasText: note })
  await expect(entry).toContainText('by Alex Rivera')

  // The dashboard's recent activity says who added it too.
  await page.goto('/')
  const recent = page.getByRole('region', { name: 'Recent activity' }).getByRole('listitem').filter({ hasText: note })
  await expect(recent).toContainText('by Alex Rivera')

  // Sam changes the deal: Alex still added it, Sam changed it last.
  await signInAs(page, SAM)
  await page.goto(dealUrl)
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  await page.getByRole('dialog').getByLabel('Value (USD)').fill('15000')
  await save(page)
  await expect(details(page)).toContainText('$15,000 USD')
  await expectAddedBy(page, 'Alex Rivera')
  await expect(details(page)).toContainText(new RegExp(`Last changed by Sam Okafor, ${DATE}`))
})

test('a sample record shows "Sample data" in place of a name (R88, R89)', async ({ page }) => {
  await signInAs(page, ALEX)
  const deals = await apiGet<{ id: number; created_by: string }[]>(page, '/deals')
  const sample = deals.find((d) => d.created_by === 'Sample data')!
  await page.goto(`/deals/${sample.id}`)
  await expect(details(page)).toContainText(new RegExp(`Sample data, ${DATE}`))
  await expect(details(page)).not.toContainText('Added by')
})
