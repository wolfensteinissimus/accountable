import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { TopBar } from './TopBar'

// The search box and the user menu have their own tests; here each only has to land in its slot.
vi.mock('./Search', () => ({ Search: () => <input aria-label="Search Accountable" /> }))
vi.mock('./UserMenu', () => ({ UserMenu: () => <button type="button">Your account, Priya Shah</button> }))

describe('TopBar', () => {
  it('has the search box on the left and the user menu at the right end (§5.3)', () => {
    const { container } = render(<TopBar />)
    const bar = container.firstElementChild!
    expect(bar).toHaveClass('top-bar')
    expect(bar.children).toHaveLength(2)
    const [left, right] = Array.from(bar.children)
    expect(left).toHaveClass('top-bar-search')
    expect(left).toContainElement(screen.getByRole('textbox', { name: 'Search Accountable' }))
    expect(right).toHaveClass('top-bar-end')
    expect(right).toContainElement(screen.getByRole('button', { name: 'Your account, Priya Shah' }))
  })
})
