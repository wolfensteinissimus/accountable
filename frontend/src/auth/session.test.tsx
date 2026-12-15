import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AuthRetryableFetchError } from '@supabase/supabase-js'
import { mockApi } from '../test/render'
import { fake, supabase } from './fakeSupabase'
import { SESSION_ENDED, SessionProvider, signOut, useMe, useSession } from './session'

vi.mock('./supabase', () => import('./fakeSupabase'))

beforeEach(() => fake.reset())
afterEach(() => vi.unstubAllGlobals())

function Probe() {
  const session = useSession()
  const me = useMe()
  return (
    <>
      <p>{session.status}</p>
      {session.status === 'signedOut' && session.reason && <p>{session.reason}</p>}
      {session.status === 'signedIn' && <p>token {session.token}</p>}
      {me.data && <p>me {me.data.name}</p>}
    </>
  )
}

function renderSession() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <SessionProvider>
        <Probe />
      </SessionProvider>
    </QueryClientProvider>,
  )
  return client
}

describe('the session (R84, R85)', () => {
  it('starts as checking, then is signed in with a saved session', async () => {
    fake.saved = { access_token: 'saved' }
    fake.holdInitial = true
    mockApi({ 'GET /me': { name: 'Alex Rivera', email: 'alex.rivera@example.com' } })
    renderSession()
    expect(screen.getByText('checking')).toBeInTheDocument()
    act(() => fake.release())
    expect(await screen.findByText('signedIn')).toBeInTheDocument()
    expect(screen.getByText('token saved')).toBeInTheDocument()
  })

  it('is signed out, with no message, without a saved session', async () => {
    renderSession()
    expect(await screen.findByText('signedOut')).toBeInTheDocument()
    expect(screen.queryByText(SESSION_ENDED)).toBeNull()
  })

  it('follows a renewed token', async () => {
    fake.saved = { access_token: 'first' }
    renderSession()
    await screen.findByText('token first')
    act(() => fake.emit('TOKEN_REFRESHED', { access_token: 'second' }))
    expect(screen.getByText('token second')).toBeInTheDocument()
  })

  it('a sign-out from another tab, or a session that ended, signs out here with the message', async () => {
    fake.saved = { access_token: 'saved' }
    renderSession()
    await screen.findByText('signedIn')
    act(() => fake.emit('SIGNED_OUT', null))
    expect(screen.getByText('signedOut')).toBeInTheDocument()
    expect(screen.getByText(SESSION_ENDED)).toBeInTheDocument()
  })

  it('useMe() reads /api/me with the token', async () => {
    fake.saved = { access_token: 'saved' }
    const api = mockApi({ 'GET /me': { name: 'Alex Rivera', email: 'alex.rivera@example.com' } })
    renderSession()
    expect(await screen.findByText('me Alex Rivera')).toBeInTheDocument()
    const init = api.mock.calls[0][1] as RequestInit
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer saved')
  })

  it('a 401 from the API ends the session with "Your session has ended. Sign in again."', async () => {
    fake.saved = { access_token: 'revoked' }
    mockApi({ 'GET /me': new Response(JSON.stringify({ detail: 'Not signed in' }), { status: 401 }) })
    const client = renderSession()
    expect(await screen.findByText(SESSION_ENDED)).toBeInTheDocument()
    expect(screen.getByText('signedOut')).toBeInTheDocument()
    expect(supabase.auth.signOut).toHaveBeenCalledWith({ scope: 'local' })
    expect(client.getQueryData(['me'])).toBeUndefined()
  })

  it('signOut() uses the local scope, clears the query cache and shows no message', async () => {
    fake.saved = { access_token: 'saved' }
    mockApi({ 'GET /me': { name: 'Alex Rivera', email: 'alex.rivera@example.com' } })
    const client = renderSession()
    await screen.findByText('me Alex Rivera')
    client.setQueryData(['deals'], [{ id: 1 }])
    await act(() => signOut())
    expect(supabase.auth.signOut).toHaveBeenCalledWith({ scope: 'local' })
    expect(screen.getByText('signedOut')).toBeInTheDocument()
    expect(screen.queryByText(SESSION_ENDED)).toBeNull()
    expect(client.getQueryData(['deals'])).toBeUndefined()
    expect(client.getQueryData(['me'])).toBeUndefined()
  })

  it('signOut() still signs out when Supabase cannot be reached', async () => {
    fake.saved = { access_token: 'saved' }
    fake.signOutError = new AuthRetryableFetchError('Failed to fetch', 0)
    mockApi({ 'GET /me': { name: 'Alex Rivera', email: 'alex.rivera@example.com' } })
    renderSession()
    await screen.findByText('signedIn')
    await act(() => signOut())
    expect(screen.getByText('signedOut')).toBeInTheDocument()
  })

  it('signOut() still signs out when the client throws', async () => {
    fake.saved = { access_token: 'saved' }
    mockApi({ 'GET /me': { name: 'Alex Rivera', email: 'alex.rivera@example.com' } })
    renderSession()
    await screen.findByText('signedIn')
    supabase.auth.signOut.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    await act(() => signOut())
    expect(screen.getByText('signedOut')).toBeInTheDocument()
  })

  it('useSession() outside a provider says so', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(() => render(<Probe />)).toThrow('useSession() needs a SessionProvider')
  })
})
