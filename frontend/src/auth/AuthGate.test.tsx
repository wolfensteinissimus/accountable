import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes, useLocation, useParams } from 'react-router'
import { fake, supabase } from './fakeSupabase'
import { AuthGate } from './AuthGate'
import { SessionProvider } from './session'

vi.mock('./supabase', () => import('./fakeSupabase'))

beforeEach(() => fake.reset())

function DealStub() {
  return <h1>Deal {useParams().id}</h1>
}
function Address() {
  return <p data-testid="address">{useLocation().pathname}</p>
}

function renderGate(url: string) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <SessionProvider>
        <MemoryRouter initialEntries={[url]}>
          <Address />
          <AuthGate>
            <Routes>
              <Route path="/deals/:id" element={<DealStub />} />
            </Routes>
          </AuthGate>
        </MemoryRouter>
      </SessionProvider>
    </QueryClientProvider>,
  )
}

describe('the gate (R80)', () => {
  it('shows only the page background while the saved session is checked', () => {
    fake.saved = { access_token: 'saved' }
    fake.holdInitial = true
    renderGate('/deals/12')
    expect(screen.queryByRole('heading')).toBeNull()
    expect(screen.queryByRole('main')).toBeNull()
    act(() => fake.release())
    expect(screen.getByRole('heading', { name: 'Deal 12' })).toBeInTheDocument()
  })

  it('signed out, shows the sign-in screen at the address asked for, then that page after signing in', async () => {
    renderGate('/deals/12')
    expect(await screen.findByRole('heading', { name: 'Sign in to Accountable' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Deal 12' })).toBeNull()
    expect(screen.getByTestId('address')).toHaveTextContent('/deals/12')

    const user = userEvent.setup()
    await user.type(screen.getByLabelText('Email'), 'alex.rivera@example.com')
    await user.type(screen.getByLabelText('Password'), 'secret{Enter}')
    expect(supabase.auth.signInWithPassword).toHaveBeenCalledOnce()
    expect(await screen.findByRole('heading', { name: 'Deal 12' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Sign in to Accountable' })).toBeNull()
    expect(screen.getByTestId('address')).toHaveTextContent('/deals/12')
  })

  it('shows the sign-in screen with the message when the session ends', async () => {
    fake.saved = { access_token: 'saved' }
    renderGate('/deals/12')
    await screen.findByRole('heading', { name: 'Deal 12' })
    act(() => fake.emit('SIGNED_OUT', null))
    expect(screen.getByRole('alert')).toHaveTextContent('Your session has ended. Sign in again.')
  })
})
