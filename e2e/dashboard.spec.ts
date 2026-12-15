import type { Page } from '@playwright/test'
import { test, expect } from './fixtures'
import { apiGet, apiPost, uniq } from './helpers'

interface Deal {
  id: number
  name: string
  stage: string
  value: number
  expected_value: number
}

const usd = (n: number) => `$${n.toLocaleString('en-US', { maximumFractionDigits: 2 })} USD`
const isOpen = (d: Deal) => ['new', 'qualified', 'proposal', 'negotiation'].includes(d.stage)
const toNumber = (s: string | null) => Number((s ?? '').replace(/[^0-9.]/g, ''))

async function nav(page: Page, label: string) {
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: label }).click()
}

test('every section of the dashboard shows data (success criterion 1)', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toContainText(/Dashboard · \w{3} \d{4}/)
  await expect(page.locator('.strip-card')).toHaveCount(6)
  await expect(page.getByRole('img', { name: 'Revenue won by month (USD)' }).locator('svg').first()).toBeVisible()
  await expect(page.getByRole('img', { name: 'Deals won and lost' }).locator('svg').first()).toBeVisible()
  await expect(page.getByRole('list', { name: 'Value reaching each stage' }).getByRole('link')).toHaveCount(5)
  await expect(page.getByRole('group', { name: 'Overdue' }).locator('.follow-card').first()).toBeVisible()
  await expect(page.getByRole('group', { name: 'Coming up' }).locator('.follow-card').first()).toBeVisible()
  await expect(page.getByRole('region', { name: 'Recent activity' }).getByRole('listitem')).toHaveCount(10)
})

test('the figures match the data (success criterion 6)', async ({ page }) => {
  await page.goto('/')
  const deals = (await apiGet<Deal[]>(page, '/deals')).filter(isOpen)
  const value = deals.reduce((t, d) => t + d.value, 0)
  const expected = deals.reduce((t, d) => t + d.expected_value, 0)
  await expect(page.getByTestId('kpi-open-pipeline')).toHaveText(usd(value))
  await expect(page.getByTestId('kpi-expected')).toHaveText(usd(expected))
  await expect(page.getByText(`${deals.length} open deals`)).toBeVisible()
})

test('winning a deal shows on the dashboard straight away (R67)', async ({ page }) => {
  const res = await apiPost(page, '/deals', { name: uniq('Dash Win'), value: 12345, stage: 'negotiation' })
  const deal = (await res.json()) as Deal
  await page.goto('/')
  await expect(page.getByTestId('kpi-won-month')).toBeVisible()
  const before = toNumber(await page.getByTestId('kpi-won-month').textContent())

  await page.goto(`/deals/${deal.id}`)
  await page.getByRole('combobox', { name: 'Stage' }).selectOption('won')
  await expect(page.getByText('Moved from Negotiation to Won').first()).toBeVisible()
  await nav(page, 'Home')
  await expect.poll(async () => toNumber(await page.getByTestId('kpi-won-month').textContent())).toBe(before + 12345)
  const first = page.getByRole('region', { name: 'Recent activity' }).getByRole('listitem').first()
  await expect(first).toContainText('Moved from Negotiation to Won')
  await expect(first).toContainText(deal.name)
})

test('a follow-up added on a contact shows under Coming up until it is done (R65, R67)', async ({ page }) => {
  await page.goto('/')
  const contacts = await apiGet<{ id: number; name: string }[]>(page, '/contacts')
  const c = contacts[3]
  const text = uniq('Dashboard follow-up')
  const today = (await apiGet<{ today: string }>(page, '/dashboard')).today
  const t = new Date(`${today}T12:00:00`)
  t.setDate(t.getDate() + 1)
  const iso = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`
  await apiPost(page, '/activities', { type: 'call', description: text, contact_id: c.id, follow_up_date: iso })

  await page.goto('/')
  const coming = page.getByRole('group', { name: 'Coming up' })
  const item = coming.locator('.follow-card', { hasText: text })
  await expect(item).toContainText('Tomorrow')
  await expect(item.getByRole('link', { name: c.name })).toHaveAttribute('href', `/contacts/${c.id}`)
  await expect(item).toContainText('Call')
  await item.getByRole('checkbox').check()
  // It stays, crossed out, so it can be unticked (R54); unticking and ticking again both save.
  await expect(item.getByRole('checkbox', { name: `Mark not done: ${text}` })).toBeChecked()
  await item.getByRole('checkbox').uncheck()
  await expect(item.getByRole('checkbox', { name: `Mark done: ${text}` })).not.toBeChecked()
  await page.reload()
  await expect(page.getByRole('group', { name: 'Coming up' })).toContainText(text)
  await page
    .getByRole('group', { name: 'Coming up' })
    .locator('.follow-card', { hasText: text })
    .getByRole('checkbox')
    .check()
  await expect(page.getByRole('checkbox', { name: `Mark not done: ${text}` })).toBeChecked()
  await page.reload()
  await expect(page.getByRole('group', { name: 'Coming up' })).toBeVisible()
  await expect(page.getByRole('group', { name: 'Coming up' })).not.toContainText(text)
})

test('strip cards, funnel bands and follow-ups link to the right pages', async ({ page }) => {
  await page.goto('/')
  await page.locator('.strip-card[data-stage=proposal]').click()
  await expect(page).toHaveURL(/\/pipeline$/)
  await nav(page, 'Home')
  await page.getByRole('list', { name: 'Value reaching each stage' }).getByRole('link').first().click()
  await expect(page).toHaveURL(/\/pipeline$/)
  await nav(page, 'Home')
  const link = page.getByRole('group', { name: 'Overdue' }).locator('.follow-card a').first()
  const href = (await link.getAttribute('href'))!
  await link.click()
  await expect(page).toHaveURL(new RegExp(`${href}$`))
})
