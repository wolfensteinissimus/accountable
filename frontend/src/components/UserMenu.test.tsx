import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { UserMenu } from './UserMenu'
import { currentChoice, setTheme } from '../theme/mode'

const me = vi.hoisted(() => ({ name: 'Alex Rivera', email: 'alex.rivera@example.com' }))
const signOut = vi.hoisted(() => vi.fn(async () => {}))
vi.mock('../auth/session', () => ({ useMe: () => ({ data: me }), signOut }))

afterEach(() => {
  setTheme('system')
  localStorage.clear()
  signOut.mockClear()
})

const button = () => screen.getByRole('button', { name: 'Your account, Alex Rivera' })

async function open() {
  const user = userEvent.setup()
  render(<UserMenu />)
  await user.click(button())
  return { user, menu: await screen.findByRole('menu') }
}

describe('the user menu (sign-in.md §5.5)', () => {
  it('is a button with the initials, named for the person', () => {
    render(<UserMenu />)
    expect(button()).toHaveTextContent(/^AR$/)
    expect(button()).toHaveClass('user-menu-button')
  })

  it('shows the name and email, three theme choices with the one in force checked, and Sign out', async () => {
    setTheme('dark')
    const { menu } = await open()
    expect(within(menu).getByText('Alex Rivera')).toHaveClass('user-menu-name')
    expect(within(menu).getByText('alex.rivera@example.com')).toHaveClass('user-menu-email')
    expect(within(menu).getByText('Theme')).toBeInTheDocument()
    const choices = within(menu).getAllByRole('menuitemradio')
    expect(choices.map((c) => c.textContent)).toEqual(['Light', 'Dark', 'System'])
    expect(choices.map((c) => c.getAttribute('aria-checked'))).toEqual(['false', 'true', 'false'])
    expect(within(menu).getByRole('menuitem', { name: 'Sign out' })).toBeInTheDocument()
  })

  it('applies a theme at once and leaves the menu open', async () => {
    const { user, menu } = await open()
    expect(within(menu).getByRole('menuitemradio', { name: 'System' })).toHaveAttribute('aria-checked', 'true')
    await user.click(within(menu).getByRole('menuitemradio', { name: 'Dark' }))
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(currentChoice()).toBe('dark')
    expect(screen.getByRole('menu')).toBeInTheDocument()
    expect(within(menu).getByRole('menuitemradio', { name: 'Dark' })).toHaveAttribute('aria-checked', 'true')
    await user.click(within(menu).getByRole('menuitemradio', { name: 'Light' }))
    expect(document.documentElement.dataset.theme).toBeUndefined()
    expect(localStorage.getItem('accountable-theme')).toBe('light')
  })

  it('signs out with Sign out', async () => {
    const { user, menu } = await open()
    await user.click(within(menu).getByRole('menuitem', { name: 'Sign out' }))
    expect(signOut).toHaveBeenCalledOnce()
  })

  it.each(['{Enter}', ' '])('opens with %s, moves with the arrows, and Escape returns to the button', async (key) => {
    const user = userEvent.setup()
    render(<UserMenu />)
    button().focus()
    await user.keyboard(key)
    const menu = await screen.findByRole('menu')
    // Opening by keyboard highlights the first item; the arrows move through the rest.
    const items = [...within(menu).getAllByRole('menuitemradio'), within(menu).getByRole('menuitem')]
    expect(items[0]).toHaveFocus()
    await user.keyboard('{ArrowDown}')
    expect(items[1]).toHaveFocus()
    await user.keyboard('{ArrowDown}{ArrowDown}')
    expect(items[3]).toHaveFocus()
    await user.keyboard('{ArrowUp}')
    expect(items[2]).toHaveFocus()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    expect(button()).toHaveFocus()
  })
})
