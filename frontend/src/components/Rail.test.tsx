import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { Rail } from './Rail'

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Rail />
    </MemoryRouter>,
  )
}

describe('Rail', () => {
  it('has the five sections with short labels', () => {
    renderAt('/')
    const links = screen.getAllByRole('link')
    expect(links.map((l) => l.textContent)).toEqual(['Home', 'Pipeline', 'Deals', 'Contacts', 'Orgs'])
  })
  it('marks the current section', () => {
    renderAt('/contacts/12')
    expect(screen.getByRole('link', { name: 'Contacts' })).toHaveClass('active')
    expect(screen.getByRole('link', { name: 'Home' })).not.toHaveClass('active')
  })
  it('ends with the mode toggle, after the five sections (§5.3)', () => {
    renderAt('/')
    const nav = screen.getByRole('navigation', { name: 'Main' })
    const toggle = screen.getByRole('button', { name: 'Switch to dark mode' })
    expect(nav.lastElementChild).toBe(toggle)
    expect(screen.getAllByRole('link').every((l) => l.compareDocumentPosition(toggle) & 4)).toBe(true)
  })
})
