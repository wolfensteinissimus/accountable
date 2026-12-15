import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { AddedBy, byLine, changedSinceAdded } from './AddedBy'

const added = {
  created_by: 'Priya Shah',
  updated_by: 'Priya Shah',
  created_at: '2026-03-12T09:15:00',
  updated_at: '2026-03-12T09:15:00',
}

describe('AddedBy (R89)', () => {
  it('says who added it and when, with the date in mono', () => {
    const { container } = render(<AddedBy record={added} />)
    expect(container).toHaveTextContent('Added by Priya Shah, 12 Mar 2026')
    expect(screen.getByText('12 Mar 2026')).toHaveClass('mono')
    expect(screen.queryByText(/Last changed/)).toBeNull()
  })

  it('says who changed it last once someone has changed it', () => {
    const { container } = render(
      <AddedBy record={{ ...added, updated_by: 'Tom Reed', updated_at: '2026-03-14T16:40:00' }} />,
    )
    expect(container).toHaveTextContent('Added by Priya Shah, 12 Mar 2026')
    expect(container).toHaveTextContent('Last changed by Tom Reed, 14 Mar 2026')
  })

  it('counts a change by the person who added it', () => {
    const { container } = render(<AddedBy record={{ ...added, updated_at: '2026-03-13T08:00:00' }} />)
    expect(container).toHaveTextContent('Last changed by Priya Shah, 13 Mar 2026')
  })

  it('shows "Sample data" in place of a name, and no change line for sample records', () => {
    const sample = { ...added, created_by: 'Sample data', updated_by: 'Sample data', updated_at: '2026-03-20T10:00:00' }
    const { container } = render(<AddedBy record={sample} />)
    expect(container).toHaveTextContent('Sample data, 12 Mar 2026')
    expect(container).not.toHaveTextContent('Added by')
    expect(container).not.toHaveTextContent('Last changed')
  })

  it('shows a person who changed a sample record', () => {
    const sample = { ...added, created_by: 'Sample data', updated_by: 'Tom Reed', updated_at: '2026-03-14T10:00:00' }
    const { container } = render(<AddedBy record={sample} />)
    expect(container).toHaveTextContent('Sample data, 12 Mar 2026')
    expect(container).toHaveTextContent('Last changed by Tom Reed, 14 Mar 2026')
  })

  it('counts it as changed when the time is later or the person is different', () => {
    // Same time, same person: not changed.
    expect(changedSinceAdded(added)).toBe(false)
    // Same time, different person (a fixed clock): changed.
    expect(changedSinceAdded({ ...added, updated_by: 'Tom Reed' })).toBe(true)
    // Later time, same person: changed.
    expect(changedSinceAdded({ ...added, updated_at: '2026-03-12T09:15:01' })).toBe(true)
    // Later time, different person: changed.
    expect(changedSinceAdded({ ...added, updated_by: 'Tom Reed', updated_at: '2026-03-14T16:40:00' })).toBe(true)
  })

  it('never counts "Sample data" as a change', () => {
    const sample = { ...added, created_by: 'Sample data', updated_by: 'Sample data' }
    expect(changedSinceAdded(sample)).toBe(false)
    expect(changedSinceAdded({ ...sample, updated_at: '2026-03-20T10:00:00' })).toBe(false)
    // A person's record can't be changed by nobody, but if it says so, still no line.
    expect(changedSinceAdded({ ...added, updated_by: 'Sample data' })).toBe(false)
  })

  it('shows the change line for a different person at the same time', () => {
    const { container } = render(<AddedBy record={{ ...added, updated_by: 'Tom Reed' }} />)
    expect(container).toHaveTextContent('Last changed by Tom Reed, 12 Mar 2026')
  })

  it('words the timeline line', () => {
    expect(byLine('Priya Shah')).toBe('by Priya Shah')
    expect(byLine('Sample data')).toBe('Sample data')
  })
})
