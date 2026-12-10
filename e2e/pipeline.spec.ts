import type { Locator, Page } from '@playwright/test'
import { test, expect } from './fixtures'
import { apiGet, row, search, uniq } from './helpers'
import { E2E_TODAY } from './today'

interface Deal {
  id: number
  name: string
  stage: string
  probability: number
  position: number
  close_date: string | null
}

const column = (page: Page, label: string) => page.getByRole('region', { name: `${label} column` })
const card = (page: Page, name: string) => page.locator('.deal-card', { hasText: name }).first()
const count = async (col: Locator) => Number(await col.getByTestId('column-count').textContent())

async function newDeal(page: Page, stage: string, name = uniq('Board Deal'), value = 10000) {
  const res = await page.request.post('/api/deals', { data: { name, value, stage } })
  expect(res.ok()).toBeTruthy()
  return (await res.json()) as Deal
}

/** Drag with the mouse to a point inside `target` (near its top by default). */
async function drag(page: Page, source: Locator, target: Locator, where: 'top' | 'middle' = 'top') {
  await source.scrollIntoViewIfNeeded()
  const s = (await source.boundingBox())!
  await page.mouse.move(s.x + s.width / 2, s.y + s.height / 2)
  await page.mouse.down()
  await page.mouse.move(s.x + s.width / 2 + 12, s.y + s.height / 2 + 12, { steps: 4 })
  const t = (await target.boundingBox())!
  const y = where === 'top' ? t.y + 12 : t.y + t.height / 2
  await page.mouse.move(t.x + t.width / 2, y, { steps: 20 })
  await page.mouse.move(t.x + t.width / 2, y + 2, { steps: 2 })
  await page.mouse.up()
}

/**
 * The board scrolls sideways (R70); bring the closed columns into view. Wait for the cards
 * first: scrolled while the board is still loading, it stops short, and a drag ends near the
 * window's edge, where the board scrolls under the pointer.
 */
async function scrollBoardToEnd(page: Page) {
  await expect(page.locator('.deal-card').first()).toBeVisible()
  await page.locator('.board').evaluate((el) => (el.scrollLeft = el.scrollWidth))
}

const deal = (page: Page, id: number) => apiGet<Deal>(page, `/deals/${id}`)

test('six columns, New to Lost; late cards marked; a card opens its deal (R70, R71)', async ({ page }) => {
  await page.goto('/pipeline')
  await expect(page.locator('.board-column h2')).toHaveText([
    'New',
    'Qualified',
    'Proposal',
    'Negotiation',
    'Won',
    'Lost',
  ])
  await expect(page.locator('.deal-card', { hasText: /Late · \d+ days?/ }).first()).toBeVisible()
  const first = column(page, 'New').locator('.deal-card').first()
  const name = (await first.locator('.deal-card-name').textContent())!
  await first.click()
  await expect(page).toHaveURL(/\/deals\/\d+$/)
  await expect(page.getByRole('heading', { level: 1 })).toContainText(name)
})

test('dragging a card to another column changes stage, probability and totals at once (R72, R73)', async ({ page }) => {
  const d = await newDeal(page, 'new', undefined, 20000)
  await page.goto('/pipeline')
  const from = column(page, 'New')
  const to = column(page, 'Proposal')
  const [fromCount, toCount] = [await count(from), await count(to)]
  const expectedBefore = await page.getByTestId('board-expected').textContent()

  // Hold the save back, so what's checked first is the optimistic update.
  let release!: () => void
  const held = new Promise<void>((r) => (release = r))
  await page.route('**/api/deals/*/move', async (route) => {
    await held
    await route.continue()
  })
  await drag(page, card(page, d.name), to.locator('.deal-card').first())
  await expect(to).toContainText(d.name)
  await expect(card(page, d.name)).toContainText('50%')
  await expect(from.getByTestId('column-count')).toHaveText(String(fromCount - 1))
  await expect(to.getByTestId('column-count')).toHaveText(String(toCount + 1))
  await expect(page.getByTestId('board-expected')).not.toHaveText(expectedBefore!)
  release()
  await page.unroute('**/api/deals/*/move')

  await expect.poll(async () => (await deal(page, d.id)).stage).toBe('proposal')
  expect((await deal(page, d.id)).probability).toBe(50)
  await page.goto('/deals')
  await search(page, 'Search deals', d.name)
  await expect(row(page, d.name)).toContainText('Proposal')
  await expect(row(page, d.name)).toContainText('50%')
})

test('dragging within a column reorders it, and the order is kept after a reload (R72)', async ({ page }) => {
  const lower = await newDeal(page, 'qualified', uniq('Lower'))
  const upper = await newDeal(page, 'qualified', uniq('Upper')) // new deals go to the top
  await page.goto('/pipeline')
  const col = column(page, 'Qualified')
  const names = () => col.locator('.deal-card-name').allTextContents()
  // The board loads its deals after the page opens, so wait for them rather than reading once.
  await expect.poll(async () => (await names()).slice(0, 2)).toEqual([upper.name, lower.name])
  await drag(page, card(page, lower.name), card(page, upper.name), 'top')
  await expect.poll(async () => (await names()).slice(0, 2)).toEqual([lower.name, upper.name])
  await expect.poll(async () => (await deal(page, lower.id)).position).toBe(0)
  await page.reload()
  await expect.poll(async () => (await names()).slice(0, 2)).toEqual([lower.name, upper.name])
  expect((await deal(page, lower.id)).stage).toBe('qualified')
})

test('a card can be moved with the keyboard (R75)', async ({ page }) => {
  const d = await newDeal(page, 'negotiation', uniq('Keyboard'))
  await page.goto('/pipeline')
  await scrollBoardToEnd(page)
  const c = card(page, d.name)
  await c.focus()
  await page.keyboard.press('Space')
  await expect(c).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('ArrowRight')
  await expect(column(page, 'Won')).toContainText(d.name)
  await page.keyboard.press('Space')
  await expect(c).not.toHaveAttribute('aria-pressed', 'true')
  await expect.poll(async () => (await deal(page, d.id)).stage).toBe('won')
  await c.focus()
  await page.keyboard.press('Space')
  await expect(c).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('Escape')
  await expect(column(page, 'Won')).toContainText(d.name)
})

test('winning by dragging closes the deal today (R31)', async ({ page }) => {
  const d = await newDeal(page, 'negotiation', uniq('To Win'))
  await page.goto('/pipeline')
  await scrollBoardToEnd(page)
  await drag(page, card(page, d.name), column(page, 'Won').locator('.deal-card').first())
  await expect(column(page, 'Won')).toContainText(d.name)
  await expect.poll(async () => (await deal(page, d.id)).close_date).toBe(E2E_TODAY)
  expect((await deal(page, d.id)).probability).toBe(100)
})

test('a deal added in a column starts at that stage, at the top (R74)', async ({ page }) => {
  const name = uniq('Column Add')
  await page.goto('/pipeline')
  await page.getByRole('button', { name: 'Add deal in Proposal' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('heading')).toHaveText('Add deal in Proposal')
  await dialog.getByLabel('Name').fill(name)
  await dialog.getByLabel('Value (USD)').fill('15000')
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(dialog).toBeHidden()
  await expect(column(page, 'Proposal').locator('.deal-card-name').first()).toHaveText(name)
  await expect(card(page, name)).toContainText('50%')
})
