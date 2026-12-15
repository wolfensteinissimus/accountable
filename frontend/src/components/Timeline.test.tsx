import { afterEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { activity } from '../test/fixtures'
import { mockApi, renderWithApp } from '../test/render'
import { Timeline } from './Timeline'

afterEach(() => vi.unstubAllGlobals())

const entry = activity

describe('Timeline', () => {
  it('shows entries in the order given, with date, time and links (R52)', () => {
    renderWithApp(
      <Timeline
        entries={[entry({ id: 2, description: 'Newer' }), entry({ id: 1, description: 'Older' })]}
        show={{ deal: true }}
      />,
    )
    const items = screen.getAllByRole('listitem')
    expect(items.map((i) => within(i).getByText(/Newer|Older/).textContent)).toEqual(['Newer', 'Older'])
    expect(within(items[0]).getByText(/10 Mar 2026 · 14:30/)).toBeInTheDocument()
    expect(within(items[0]).getByRole('link', { name: 'Scanners' })).toHaveAttribute('href', '/deals/2')
    expect(within(items[0]).queryByRole('link', { name: 'Priya Shah' })).toBeNull()
  })

  it('says who added each entry, and "Sample data" for sample entries (R89)', () => {
    renderWithApp(
      <Timeline
        entries={[
          entry({ id: 1, created_by: 'Tom Reed', updated_by: 'Tom Reed' }),
          entry({ id: 2, type: 'stage_change', system: true, description: 'Moved to Won' }),
          entry({ id: 3, created_by: 'Sample data', updated_by: 'Sample data' }),
        ]}
        show={{}}
      />,
    )
    const [tom, system, sample] = screen.getAllByRole('listitem')
    expect(within(tom).getByText('by Tom Reed')).toBeInTheDocument()
    expect(within(system).getByText('by Alex Rivera')).toBeInTheDocument()
    expect(within(sample).getByText('Sample data')).toBeInTheDocument()
    expect(within(sample).queryByText(/^by /)).toBeNull()
  })

  it('has no edit or delete on system entries (R53)', () => {
    renderWithApp(
      <Timeline
        entries={[
          entry({ id: 1, type: 'stage_change', system: true, description: 'Moved from New to Qualified' }),
          entry({ id: 2 }),
        ]}
        show={{}}
      />,
    )
    const [system, user] = screen.getAllByRole('listitem')
    expect(system).toHaveClass('system')
    expect(within(system).queryByRole('button')).toBeNull()
    expect(within(user).getByRole('button', { name: 'Actions for Entry 2' })).toBeInTheDocument()
  })

  it('shows a follow-up, says when it is overdue, and marks it done (R54)', async () => {
    const fetch = mockApi({ 'PATCH /activities/1/done': { id: 1 } })
    renderWithApp(<Timeline entries={[entry({ id: 1, follow_up_date: '2026-03-14' })]} show={{}} today="2026-03-20" />)
    expect(screen.getByText('Follow up 14 Mar')).toBeInTheDocument()
    expect(screen.getByText('· Overdue')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('checkbox', { name: 'Done: follow up 14 Mar' }))
    await waitFor(() =>
      expect(fetch).toHaveBeenCalledWith(
        '/api/activities/1/done',
        expect.objectContaining({ method: 'PATCH', body: '{"done":true}' }),
      ),
    )
  })

  it('is not overdue when due today or done', () => {
    renderWithApp(
      <Timeline
        entries={[
          entry({ id: 1, follow_up_date: '2026-03-20' }),
          entry({ id: 2, follow_up_date: '2026-03-01', done: true }),
        ]}
        show={{}}
        today="2026-03-20"
      />,
    )
    expect(screen.queryByText('· Overdue')).toBeNull()
    expect(screen.getByText('· Done')).toBeInTheDocument()
  })

  it('offers to log the first activity when empty', async () => {
    const onLog = vi.fn()
    renderWithApp(<Timeline entries={[]} show={{}} onLog={onLog} />)
    expect(screen.getByText('No activities yet.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Log the first one.' }))
    expect(onLog).toHaveBeenCalled()
  })
})
