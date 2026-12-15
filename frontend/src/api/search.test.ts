import { createElement, type ReactNode } from 'react'
import { act, renderHook } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useSearch, type SearchResults } from './search'

const results = (name: string): SearchResults => ({
  organizations: { items: [{ id: 1, name, industry: 'Retail' }], more: false },
  contacts: { items: [], more: false },
  deals: { items: [], more: false },
})

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return createElement(QueryClientProvider, { client }, children)
}

/** fetch whose answers the test releases by hand, per query text. */
function deferredFetch() {
  const pending = new Map<string, (r: Response) => void>()
  const fn = vi.fn((input: RequestInfo | URL) => {
    const q = new URL(String(input), 'http://x').searchParams.get('q') ?? ''
    return new Promise<Response>((resolve) => pending.set(q, resolve))
  })
  vi.stubGlobal('fetch', fn)
  const answer = async (q: string, body: unknown, status = 200) => {
    await act(async () => {
      pending.get(q)!(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }))
      // Let the response settle; TanStack Query notifies on a zero-length timer.
      await vi.advanceTimersByTimeAsync(0)
    })
  }
  return { fn, answer }
}

const pause = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

describe('useSearch (R92, §5.5)', () => {
  beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: false }))
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('sends nothing for one character, even after trimming spaces', async () => {
    const { fn } = deferredFetch()
    const { result } = renderHook(({ text }) => useSearch(text), { wrapper, initialProps: { text: ' a ' } })
    await pause(500)
    expect(fn).not.toHaveBeenCalled()
    expect(result.current.answer).toBeUndefined()
  })

  it('sends one request after a 200 ms pause, however fast the typing', async () => {
    const { fn, answer } = deferredFetch()
    const { result, rerender } = renderHook(({ text }) => useSearch(text), { wrapper, initialProps: { text: 'a' } })
    for (const text of ['ac', 'acm', 'acme']) {
      rerender({ text })
      await pause(100)
    }
    expect(fn).not.toHaveBeenCalled()
    await pause(199 - 100)
    expect(fn).not.toHaveBeenCalled()
    await pause(1)
    expect(fn).toHaveBeenCalledTimes(1)
    expect(String(fn.mock.calls[0][0])).toBe('/api/search?q=acme')
    await answer('acme', results('Acme Ltd'))
    expect(result.current.answer?.text).toBe('acme')
    expect(result.current.answer?.results.organizations.items[0].name).toBe('Acme Ltd')
  })

  it('trims the text and encodes it', async () => {
    const { fn } = deferredFetch()
    renderHook(() => useSearch('  50%_off & co '), { wrapper })
    await pause(200)
    expect(String(fn.mock.calls[0][0])).toBe('/api/search?q=50%25_off%20%26%20co')
  })

  it('never lets a late answer to older text replace the newer one', async () => {
    const { answer } = deferredFetch()
    const { result, rerender } = renderHook(({ text }) => useSearch(text), { wrapper, initialProps: { text: 'ac' } })
    await pause(200)
    rerender({ text: 'acm' })
    await pause(200)
    await answer('acm', results('Acme Ltd'))
    expect(result.current.answer?.text).toBe('acm')
    await answer('ac', results('Acorn Bakery'))
    expect(result.current.answer?.text).toBe('acm')
    expect(result.current.answer?.results.organizations.items[0].name).toBe('Acme Ltd')
  })

  it('keeps the last answer, labelled with its own text, while the next is on its way', async () => {
    const { answer } = deferredFetch()
    const { result, rerender } = renderHook(({ text }) => useSearch(text), { wrapper, initialProps: { text: 'ac' } })
    await pause(200)
    await answer('ac', results('Acorn Bakery'))
    rerender({ text: 'acx' })
    await pause(200)
    expect(result.current.answer?.text).toBe('ac')
  })

  it('shows nothing once the text is cut back under 2 characters', async () => {
    const { answer } = deferredFetch()
    const { result, rerender } = renderHook(({ text }) => useSearch(text), { wrapper, initialProps: { text: 'ac' } })
    await pause(200)
    await answer('ac', results('Acorn Bakery'))
    rerender({ text: 'a' })
    expect(result.current.answer).toBeUndefined()
  })

  it('reports a failed search', async () => {
    const { answer } = deferredFetch()
    const { result } = renderHook(() => useSearch('acme'), { wrapper })
    await pause(200)
    await answer('acme', { detail: 'boom' }, 500)
    expect(result.current.isError).toBe(true)
    expect(result.current.answer).toBeUndefined()
  })
})
