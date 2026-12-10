import { afterEach, describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ModeToggle } from './ModeToggle'
import { MODE_KEY } from '../theme/mode'

afterEach(() => {
  localStorage.clear()
  delete document.documentElement.dataset.theme
})

describe('the mode toggle (R7, §5.3)', () => {
  it('in light mode offers dark', () => {
    render(<ModeToggle />)
    const button = screen.getByRole('button', { name: 'Switch to dark mode' })
    expect(button).toHaveTextContent('Dark')
  })
  it('switches to dark and then offers light', async () => {
    render(<ModeToggle />)
    await userEvent.click(screen.getByRole('button', { name: 'Switch to dark mode' }))
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(localStorage.getItem(MODE_KEY)).toBe('dark')
    expect(screen.getByRole('button', { name: 'Switch to light mode' })).toHaveTextContent('Light')
  })
  it('starts as Light when the page loaded in dark mode', () => {
    document.documentElement.dataset.theme = 'dark'
    render(<ModeToggle />)
    expect(screen.getByRole('button', { name: 'Switch to light mode' })).toBeInTheDocument()
  })
  it('works from the keyboard with Enter and Space', async () => {
    render(<ModeToggle />)
    await userEvent.tab()
    expect(screen.getByRole('button', { name: 'Switch to dark mode' })).toHaveFocus()
    await userEvent.keyboard('{Enter}')
    expect(document.documentElement.dataset.theme).toBe('dark')
    await userEvent.keyboard(' ')
    expect(document.documentElement.dataset.theme).toBeUndefined()
  })
})
