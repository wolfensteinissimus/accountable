import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, useLocation } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Search, SEARCH_ERROR } from './Search'
import { mockApi } from '../test/render'
import type { SearchResults } from '../api/search'

const ACME: SearchResults = {
  organizations: { items: [{ id: 1, name: 'Acme Ltd', industry: 'Manufacturing' }], more: false },
  contacts: {
    items: [
      { id: 11, name: 'Ada Acme', organization_name: 'Acme Ltd' },
      { id: 12, name: 'Bea Acmeson', organization_name: null },
    ],
    more: true,
  },
  deals: { items: [{ id: 21, name: 'Acme renewal', organization_name: 'Acme Ltd', stage: 'proposal' }], more: false },
}
const NONE: SearchResults = {
  organizations: { items: [], more: false },
  contacts: { items: [], more: false },
  deals: { items: [], more: false },
}

function Address() {
  const { pathname, search } = useLocation()
  return <p data-testid="address">{pathname + search}</p>
}

function renderSearch() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/']}>
        <Search />
        <Address />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

const box = () => screen.getByRole('combobox', { name: 'Search Accountable' })
const address = () => screen.getByTestId('address').textContent
const highlighted = () => screen.getAllByRole('option').find((o) => o.getAttribute('aria-selected') === 'true')

async function typeAndWait(text: string) {
  const user = userEvent.setup()
  await user.type(box(), text)
  await screen.findByRole('listbox')
  return user
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('Search box (R90–R95, §5.5)', () => {
  it('is named "Search Accountable" and follows the combobox pattern', async () => {
    mockApi({ 'GET /search?q=acme': ACME })
    renderSearch()
    expect(box()).toHaveAttribute('placeholder', 'Search organizations, contacts and deals')
    expect(box()).toHaveAttribute('aria-expanded', 'false')
    await typeAndWait('acme')
    expect(box()).toHaveAttribute('aria-expanded', 'true')
    const list = screen.getByRole('listbox')
    expect(box()).toHaveAttribute('aria-controls', list.id)
    expect(box()).toHaveAttribute('aria-activedescendant', highlighted()!.id)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('shows the groups in order under their headings, with the hints and the stage badge', async () => {
    mockApi({ 'GET /search?q=acme': ACME })
    renderSearch()
    await typeAndWait('acme')
    const groups = screen.getAllByRole('group')
    expect(
      groups.map(
        (g) =>
          g.getAttribute('aria-labelledby') && document.getElementById(g.getAttribute('aria-labelledby')!)!.textContent,
      ),
    ).toEqual(['Organizations', 'Contacts', 'Deals'])
    expect(within(groups[0]).getByRole('option')).toHaveTextContent('Acme LtdManufacturing')
    expect(
      within(groups[1])
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['Ada AcmeAcme Ltd', 'Bea Acmeson', 'See all in Contacts'])
    expect(within(groups[2]).getByRole('option')).toHaveTextContent('Acme renewalAcme LtdProposal')
  })

  it('leaves out an empty group and the see-all line when there are no more', async () => {
    mockApi({
      'GET /search?q=bea': { ...NONE, contacts: { items: [ACME.contacts.items[1]], more: false } },
    })
    renderSearch()
    await typeAndWait('bea')
    expect(screen.getAllByRole('group')).toHaveLength(1)
    expect(screen.queryByText(/See all/)).not.toBeInTheDocument()
  })

  it('announces the number of results', async () => {
    mockApi({ 'GET /search?q=acme': ACME })
    renderSearch()
    await typeAndWait('acme')
    expect(screen.getByRole('status')).toHaveTextContent('4 results')
  })

  it('highlights the first result, so Enter opens the best match and clears the box', async () => {
    mockApi({ 'GET /search?q=acme': ACME })
    renderSearch()
    const user = await typeAndWait('acme')
    expect(highlighted()).toHaveTextContent('Acme Ltd')
    await user.keyboard('{Enter}')
    expect(address()).toBe('/organizations/1')
    expect(box()).toHaveValue('')
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
  })

  it('moves with the down and up arrows and opens the highlighted result', async () => {
    mockApi({ 'GET /search?q=acme': ACME })
    renderSearch()
    const user = await typeAndWait('acme')
    await user.keyboard('{ArrowDown}{ArrowDown}')
    expect(highlighted()).toHaveTextContent('Bea Acmeson')
    await user.keyboard('{ArrowUp}')
    expect(highlighted()).toHaveTextContent('Ada Acme')
    await user.keyboard('{Enter}')
    expect(address()).toBe('/contacts/11')
    expect(box()).toHaveValue('')
  })

  it('opens a result clicked with the mouse', async () => {
    mockApi({ 'GET /search?q=acme': ACME })
    renderSearch()
    const user = await typeAndWait('acme')
    await user.click(screen.getByRole('option', { name: /Acme renewal/ }))
    expect(address()).toBe('/deals/21')
    expect(box()).toHaveValue('')
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
  })

  it('"See all in Contacts" opens the contacts table with the same text', async () => {
    mockApi({ 'GET /search?q=acme': ACME })
    renderSearch()
    const user = await typeAndWait('acme')
    await user.click(screen.getByRole('option', { name: 'See all in Contacts' }))
    expect(address()).toBe('/contacts?q=acme')
  })

  it('Escape closes the results and keeps the text', async () => {
    mockApi({ 'GET /search?q=acme': ACME })
    renderSearch()
    const user = await typeAndWait('acme')
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    expect(box()).toHaveValue('acme')
    expect(box()).toHaveAttribute('aria-expanded', 'false')
    expect(address()).toBe('/')
    await user.keyboard('{ArrowDown}')
    expect(await screen.findByRole('listbox')).toBeInTheDocument()
  })

  it('says when nothing is found', async () => {
    mockApi({ 'GET /search?q=acme': NONE })
    renderSearch()
    await typeAndWait('acme')
    expect(screen.getByRole('listbox')).toHaveTextContent('Nothing found for “acme”.')
    expect(screen.getByRole('status')).toHaveTextContent('Nothing found for “acme”.')
  })

  it('says when the search fails', async () => {
    mockApi({ 'GET /search?q=acme': new Response('{}', { status: 500 }) })
    renderSearch()
    await typeAndWait('acme')
    expect(screen.getByRole('listbox')).toHaveTextContent(SEARCH_ERROR)
  })

  it('shows nothing for one character', async () => {
    const fetch = mockApi({})
    renderSearch()
    await userEvent.setup().type(box(), 'a')
    await new Promise((r) => setTimeout(r, 300))
    expect(fetch).not.toHaveBeenCalled()
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
  })
})

describe('Search timing (§5.5)', () => {
  it('sends one request after a 200 ms pause, however fast the typing', async () => {
    vi.useFakeTimers()
    const fetch = mockApi({ 'GET /search?q=acme': ACME })
    renderSearch()
    for (const text of ['a', 'ac', 'acm', 'acme']) {
      fireEvent.change(box(), { target: { value: text } })
      await act(() => vi.advanceTimersByTimeAsync(150))
    }
    expect(fetch).not.toHaveBeenCalled()
    await act(() => vi.advanceTimersByTimeAsync(50))
    expect(fetch).toHaveBeenCalledTimes(1)
    await act(() => vi.advanceTimersByTimeAsync(10))
    expect(screen.getByRole('listbox')).toHaveTextContent('Acme Ltd')
  })

  it('a late answer to older text does not replace the newer one', async () => {
    vi.useFakeTimers()
    let releaseOld: () => void = () => {}
    mockApi({
      'GET /search?q=ac': () =>
        new Promise((resolve) => {
          releaseOld = () =>
            resolve({ ...NONE, organizations: { items: [{ id: 9, name: 'Acorn', industry: null }], more: false } })
        }),
      'GET /search?q=acm': ACME,
    })
    renderSearch()
    fireEvent.change(box(), { target: { value: 'ac' } })
    await act(() => vi.advanceTimersByTimeAsync(200))
    fireEvent.change(box(), { target: { value: 'acm' } })
    await act(() => vi.advanceTimersByTimeAsync(200))
    await act(() => vi.advanceTimersByTimeAsync(10))
    expect(screen.getByRole('listbox')).toHaveTextContent('Acme Ltd')
    await act(async () => {
      releaseOld()
      await vi.advanceTimersByTimeAsync(10)
    })
    expect(screen.getByRole('listbox')).toHaveTextContent('Acme Ltd')
    expect(screen.getByRole('listbox')).not.toHaveTextContent('Acorn')
    expect(highlighted()).toHaveTextContent('Acme Ltd')
  })
})
