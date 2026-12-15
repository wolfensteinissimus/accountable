import { afterEach, describe, expect, it, vi } from 'vitest'
import { api, ApiError, setRequestAuth } from './client'

afterEach(() => {
  setRequestAuth(null)
  vi.unstubAllGlobals()
})

function stubFetch(status: number, body: unknown = {}) {
  const fn = vi.fn<typeof fetch>(async () =>
    status === 204 ? new Response(null, { status }) : new Response(JSON.stringify(body), { status }),
  )
  vi.stubGlobal('fetch', fn)
  return fn
}

const headersOf = (fn: ReturnType<typeof stubFetch>, call = 0) =>
  (fn.mock.calls[call][1] as RequestInit).headers as Record<string, string>

describe('the API client (R83, R84)', () => {
  it('sends the current token with every request', async () => {
    let token = 'first'
    setRequestAuth({ token: async () => token, onUnauthorized: vi.fn() })
    const fetch = stubFetch(200, { ok: true })
    await api.get('/deals')
    token = 'renewed'
    await api.post('/deals', { name: 'Scanners' })
    await api.put('/deals/1', {})
    await api.patch('/deals/1', {})
    await api.del('/deals/1')
    expect(headersOf(fetch, 0)).toEqual({ Authorization: 'Bearer first' })
    for (const call of [1, 2, 3, 4]) expect(headersOf(fetch, call).Authorization).toBe('Bearer renewed')
    expect(headersOf(fetch, 1)['Content-Type']).toBe('application/json')
  })

  it('sends no Authorization header without a token', async () => {
    setRequestAuth({ token: async () => null, onUnauthorized: vi.fn() })
    const fetch = stubFetch(200)
    await api.get('/meta')
    expect(headersOf(fetch).Authorization).toBeUndefined()
  })

  it('a 401 ends the session and still fails the request', async () => {
    const onUnauthorized = vi.fn()
    setRequestAuth({ token: async () => 'expired', onUnauthorized })
    stubFetch(401, { detail: 'Not signed in' })
    await expect(api.get('/deals')).rejects.toEqual(new ApiError(401, 'Not signed in'))
    expect(onUnauthorized).toHaveBeenCalledOnce()
  })

  it('other failures leave the session alone', async () => {
    const onUnauthorized = vi.fn()
    setRequestAuth({ token: async () => 'good', onUnauthorized })
    stubFetch(404, { detail: 'Not found' })
    await expect(api.get('/deals/99')).rejects.toBeInstanceOf(ApiError)
    expect(onUnauthorized).not.toHaveBeenCalled()
  })
})
