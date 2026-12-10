import type { Page } from '@playwright/test'
import { test, expect } from './fixtures'
import { apiGet, save, uniq } from './helpers'
import { E2E_NOON } from './today'

interface Contact {
  id: number
  name: string
  status: string
  organization_id: number | null
}

async function newContactWithDeal(page: Page, status: 'lead' | 'qualified') {
  const orgs = await apiGet<{ id: number; name: string }[]>(page, '/organizations')
  const org = orgs[0]
  const contact = await (
    await page.request.post('/api/contacts', { data: { name: uniq('Tess Timeline'), status, organization_id: org.id } })
  ).json()
  const deal = await (
    await page.request.post('/api/deals', {
      data: {
        name: uniq('Timeline Deal'),
        value: 12000,
        contact_id: contact.id,
        organization_id: org.id,
        stage: 'negotiation',
      },
    })
  ).json()
  return { org, contact, deal }
}

function timeline(page: Page) {
  return page.getByRole('list', { name: 'Timeline' })
}

async function logActivity(page: Page, type: string, text: string, followUp?: string) {
  await page.getByRole('button', { name: 'Log activity' }).first().click()
  const dialog = page.getByRole('dialog')
  await dialog.getByText(type, { exact: true }).click()
  await dialog.getByLabel(/What happened/).fill(text)
  if (followUp) await dialog.getByLabel('Follow-up date').fill(followUp)
  await dialog.getByRole('button', { name: 'Log activity' }).click()
  await expect(dialog).toBeHidden()
}

test('log, edit, complete and delete activities on a contact and a deal (R50–R54)', async ({ page }) => {
  const { org, contact, deal } = await newContactWithDeal(page, 'lead')
  const tomorrow = new Date(E2E_NOON.getTime() + 86_400_000).toISOString().slice(0, 10)

  // From the contact: linked to the contact only, at the top of their timeline.
  await page.goto(`/contacts/${contact.id}`)
  await expect(page.getByText('No activities yet.')).toBeVisible()
  await logActivity(page, 'Call', 'Discussed delivery dates', tomorrow)
  await expect(timeline(page).getByRole('listitem').first()).toContainText('Discussed delivery dates')
  await expect(timeline(page).getByRole('listitem').first()).toContainText('Follow up')

  // From the deal: on the deal's, the contact's and the organization's timelines.
  await page.goto(`/deals/${deal.id}`)
  await logActivity(page, 'Note', 'Budget confirmed')
  await expect(timeline(page).getByRole('listitem').first()).toContainText('Budget confirmed')
  await expect(timeline(page)).not.toContainText('Discussed delivery dates')
  await page.goto(`/contacts/${contact.id}`)
  await expect(timeline(page).getByRole('listitem').first()).toContainText('Budget confirmed')
  await page.goto(`/organizations/${org.id}`)
  await expect(timeline(page)).toContainText('Budget confirmed')
  await expect(timeline(page)).toContainText('Discussed delivery dates')

  // Edit, mark the follow-up done and undo, then delete.
  await page.goto(`/contacts/${contact.id}`)
  const call = timeline(page).getByRole('listitem').filter({ hasText: 'Discussed delivery dates' })
  await call.getByRole('button', { name: /Actions for/ }).click()
  await page.getByRole('menuitem', { name: 'Edit' }).click()
  await page
    .getByRole('dialog')
    .getByLabel(/What happened/)
    .fill('Agreed delivery dates')
  await save(page)
  const edited = timeline(page).getByRole('listitem').filter({ hasText: 'Agreed delivery dates' })
  await edited.getByRole('checkbox').check()
  await expect(edited).toContainText('Done')
  await page.reload()
  await expect(
    timeline(page).getByRole('listitem').filter({ hasText: 'Agreed delivery dates' }).getByRole('checkbox'),
  ).toBeChecked()
  await timeline(page)
    .getByRole('listitem')
    .filter({ hasText: 'Agreed delivery dates' })
    .getByRole('checkbox')
    .uncheck()
  await expect(timeline(page).getByRole('listitem').filter({ hasText: 'Agreed delivery dates' })).not.toContainText(
    'Done',
  )
  await timeline(page)
    .getByRole('listitem')
    .filter({ hasText: 'Agreed delivery dates' })
    .getByRole('button', { name: /Actions for/ })
    .click()
  await page.getByRole('menuitem', { name: 'Delete' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click()
  await expect(timeline(page)).not.toContainText('Agreed delivery dates')
})

test('a stage change from the deal page shows on the deal and the contact; winning makes a lead a customer (R31)', async ({
  page,
}) => {
  const { contact, deal } = await newContactWithDeal(page, 'lead')
  await page.goto(`/deals/${deal.id}`)
  await page.getByRole('region', { name: 'Details' }).getByRole('combobox').selectOption('won')
  await expect(timeline(page).getByRole('listitem').first()).toContainText('Moved from Negotiation to Won')
  await expect(page.getByRole('region', { name: 'Details' })).toContainText('100%')
  // System entries can't be edited or deleted.
  await expect(timeline(page).getByRole('listitem').first().getByRole('button')).toHaveCount(0)

  await page.goto(`/contacts/${contact.id}`)
  await expect(page.getByRole('region', { name: 'Details' })).toContainText('Customer')
  const items = timeline(page).getByRole('listitem')
  await expect(items.nth(0)).toContainText('Status changed from Lead to Customer')
  await expect(items.nth(1)).toContainText('Moved from Negotiation to Won')
  const after = await apiGet<Contact>(page, `/contacts/${contact.id}`)
  expect(after.status).toBe('customer')
})
