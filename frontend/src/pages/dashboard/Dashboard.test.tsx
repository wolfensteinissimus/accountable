import { afterEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Activity, DashboardData } from '../../api/types'
import { meta } from '../../test/fixtures'
import { mockApi, renderWithApp } from '../../test/render'
import { Dashboard } from '../Dashboard'

afterEach(() => vi.unstubAllGlobals())

const task = (id: number, follow_up_date: string, description: string): Activity => ({
  id,
  type: 'call',
  description,
  occurred_at: '2026-06-01T10:00:00',
  contact_id: 3,
  contact_name: 'Priya Shah',
  deal_id: 4,
  deal_name: 'Scanners',
  follow_up_date,
  done: false,
  system: false,
  created_by: 'Priya Shah',
  updated_by: 'Priya Shah',
})

const data: DashboardData = {
  today: '2026-06-15',
  kpis: {
    open_value: 7000,
    open_count: 3,
    expected_revenue: 3500,
    won_this_month: 500,
    won_last_month: 400,
    won_this_month_count: 1,
    win_rate: 75,
    won_12m_count: 3,
    lost_12m_count: 1,
    late_count: 2,
  },
  monthly: Array.from({ length: 12 }, (_, i) => ({
    month: `2026-${String(i + 1).padStart(2, '0')}`,
    revenue_won: i * 100,
    won_count: i % 3,
    lost_count: i % 2,
  })),
  funnel: [
    { stage: 'new', value: 9100, count: 6 },
    { stage: 'qualified', value: 8100, count: 5 },
    { stage: 'proposal', value: 8100, count: 5 },
    { stage: 'negotiation', value: 6100, count: 4 },
    { stage: 'won', value: 2100, count: 3 },
  ],
  stages: (['new', 'qualified', 'proposal', 'negotiation', 'won', 'lost'] as const).map((stage, i) => ({
    stage,
    count: i,
    value: i * 1000,
    expected: i < 4 ? i * 100 : null,
    late: 0,
    top: i === 2 ? [{ id: 9, name: 'Late one', value: 2000, is_late: true }] : [],
  })),
  overdue: [task(1, '2026-06-12', 'Chase the contract')],
  upcoming: [task(2, '2026-06-15', 'Call about budget'), task(3, '2026-06-18', 'Send the quote')],
  recent: [
    { ...task(5, '', 'Moved from New to Qualified'), type: 'stage_change', system: true, follow_up_date: null },
    { ...task(6, '', 'Kick-off call'), follow_up_date: null, created_by: 'Sample data', updated_by: 'Sample data' },
  ],
}

function setup() {
  return mockApi({
    'GET /dashboard': data,
    'GET /meta': meta,
    'PATCH /activities/1/done': { id: 1 },
    'GET /organizations': [],
    'GET /contacts': [],
  })
}

describe('Dashboard', () => {
  it('shows the month, the KPIs with USD and the change on last month (R60)', async () => {
    setup()
    renderWithApp(<Dashboard />)
    expect(await screen.findByTestId('kpi-open-pipeline')).toHaveTextContent('$7,000 USD')
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Dashboard · Jun 2026')
    expect(screen.getByTestId('kpi-expected')).toHaveTextContent('$3,500 USD')
    expect(screen.getByTestId('kpi-won-month')).toHaveTextContent('$500 USD')
    expect(screen.getByText('+25% on last month')).toBeInTheDocument()
    expect(screen.getByTestId('kpi-win-rate')).toHaveTextContent('75%')
  })

  it('has the pipeline strip with six stages and a late badge (R64)', async () => {
    setup()
    renderWithApp(<Dashboard />)
    await screen.findByText('2 late')
    expect(document.querySelectorAll('.strip-card')).toHaveLength(6)
    const proposal = document.querySelector('[data-stage=proposal]') as HTMLElement
    expect(within(proposal).getByText('Late')).toBeInTheDocument()
    expect(proposal).toHaveAttribute('href', '/pipeline')
    expect(screen.getAllByText('Last 12 months').length).toBeGreaterThanOrEqual(2)
  })

  it('lists follow-ups with links and marks one done (R65, R54)', async () => {
    const fetch = setup()
    renderWithApp(<Dashboard />)
    const overdue = await screen.findByRole('group', { name: 'Overdue' })
    expect(within(overdue).getByText('3d late')).toBeInTheDocument()
    expect(within(overdue).getByRole('link', { name: 'Scanners' })).toHaveAttribute('href', '/deals/4')
    expect(within(overdue).getByRole('link', { name: 'Priya Shah' })).toHaveAttribute('href', '/contacts/3')
    const coming = screen.getByRole('group', { name: 'Coming up' })
    expect(within(coming).getByText('Today')).toBeInTheDocument()
    expect(within(coming).getByText('18 Jun')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('checkbox', { name: 'Mark done: Chase the contract' }))
    await waitFor(() =>
      expect(fetch).toHaveBeenCalledWith(
        '/api/activities/1/done',
        expect.objectContaining({ method: 'PATCH', body: JSON.stringify({ done: true }) }),
      ),
    )
  })

  it('shows each follow-up type and the due date of overdue ones (R65)', async () => {
    setup()
    renderWithApp(<Dashboard />)
    const overdue = await screen.findByRole('group', { name: 'Overdue' })
    expect(within(overdue).getByText('Call')).toBeInTheDocument()
    expect(within(overdue).getByText('12 Jun')).toBeInTheDocument()
    expect(within(screen.getByRole('group', { name: 'Coming up' })).getAllByText('Call')).toHaveLength(2)
  })

  it('keeps a follow-up ticked here on the list so it can be unticked (R54)', async () => {
    const fetch = setup()
    renderWithApp(<Dashboard />)
    await userEvent.click(await screen.findByRole('checkbox', { name: 'Mark done: Chase the contract' }))
    const undo = await screen.findByRole('checkbox', { name: 'Mark not done: Chase the contract' })
    expect(undo).toBeChecked()
    expect(screen.queryByText('1 overdue')).not.toBeInTheDocument()
    await userEvent.click(undo)
    await waitFor(() =>
      expect(fetch).toHaveBeenCalledWith(
        '/api/activities/1/done',
        expect.objectContaining({ method: 'PATCH', body: JSON.stringify({ done: false }) }),
      ),
    )
    expect(await screen.findByRole('checkbox', { name: 'Mark done: Chase the contract' })).not.toBeChecked()
    expect(screen.getByText('1 overdue')).toBeInTheDocument()
  })

  it('gives each chart an accessible title and a table of its figures (§5.6)', async () => {
    setup()
    renderWithApp(<Dashboard />)
    expect(await screen.findByRole('img', { name: 'Revenue won by month (USD)' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Deals won and lost' })).toBeInTheDocument()
    expect(screen.getByRole('table', { name: 'Revenue won by month' })).toBeInTheDocument()
    expect(screen.getByRole('table', { name: 'Deals won and lost by month' })).toBeInTheDocument()
  })

  it('shows the funnel bands with stage names and counts (R63)', async () => {
    setup()
    renderWithApp(<Dashboard />)
    const funnel = await screen.findByRole('list', { name: 'Value reaching each stage' })
    const bands = within(funnel).getAllByRole('link')
    expect(bands.map((b) => b.getAttribute('aria-label'))).toEqual([
      'New: $9,100 USD, 6 deals',
      'Qualified: $8,100 USD, 5 deals',
      'Proposal: $8,100 USD, 5 deals',
      'Negotiation: $6,100 USD, 4 deals',
      'Won: $2,100 USD, 3 deals',
    ])
  })

  it('shows recent activity with links and who added each (R66, R89)', async () => {
    setup()
    renderWithApp(<Dashboard />)
    const recent = await screen.findByRole('region', { name: 'Recent activity' })
    const [moved, kickOff] = within(recent).getAllByRole('listitem')
    expect(within(moved).getByText('Moved from New to Qualified')).toBeInTheDocument()
    expect(within(moved).getByRole('link', { name: 'Scanners' })).toBeInTheDocument()
    expect(within(moved).getByText('by Priya Shah')).toBeInTheDocument()
    expect(within(kickOff).getByText('Sample data')).toBeInTheDocument()
  })
})
