import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { StageBadge, StatusBadge } from './Badge'
import { CloseDate, LatePill } from './LateMarker'

describe('badges', () => {
  it('colours a stage', () => {
    render(<StageBadge stage="negotiation" />)
    const badge = screen.getByText('Negotiation')
    expect(badge.style.background).toBe('var(--stage-negotiation)')
    expect(badge.style.color).toBe('var(--on-fill-strong)')
  })
  it('colours a status', () => {
    render(<StatusBadge status="customer" />)
    expect(screen.getByText('Customer').style.background).toBe('var(--primary)')
  })
})

describe('late markers (R17, R35, §5.6)', () => {
  it('adds the word Late, not only colour', () => {
    render(<CloseDate date="2026-03-01" late />)
    expect(screen.getByText('Late')).toBeInTheDocument()
    expect(screen.getByText('1 Mar 2026')).toHaveClass('late-date')
  })
  it('shows an on-time date plainly', () => {
    render(<CloseDate date="2026-03-01" late={false} />)
    expect(screen.queryByText('Late')).toBeNull()
  })
  it('counts the days late on a card', () => {
    render(<LatePill date="2026-03-01" today="2026-03-13" />)
    expect(screen.getByText('Late · 12 days')).toBeInTheDocument()
  })
})
