import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AuthApiError, AuthRetryableFetchError, type AuthError } from '@supabase/supabase-js'
import { fake, supabase } from './fakeSupabase'
import { NO_CONNECTION, SignIn, TOO_MANY_TRIES, WRONG_CREDENTIALS } from './SignIn'

vi.mock('./supabase', () => import('./fakeSupabase'))

beforeEach(() => fake.reset())

async function fillIn(email = 'alex.rivera@example.com', password = 'secret') {
  const user = userEvent.setup()
  render(<SignIn />)
  await user.type(screen.getByLabelText('Email'), email)
  await user.type(screen.getByLabelText('Password'), `${password}{Enter}`)
  return user
}

describe('the sign-in screen (R80, R81, §5.5)', () => {
  it('has the title, labelled fields for password managers, and the note about accounts', () => {
    render(<SignIn />)
    expect(screen.getByRole('heading', { level: 1, name: 'Sign in to Accountable' })).toBeInTheDocument()
    expect(screen.getByLabelText('Email')).toHaveAttribute('autocomplete', 'email')
    expect(screen.getByLabelText('Password')).toHaveAttribute('autocomplete', 'current-password')
    expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'password')
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled()
    expect(screen.getByText('Need an account? Ask the person who runs Accountable for your team.')).toBeInTheDocument()
    expect(screen.getByRole('alert')).toBeEmptyDOMElement()
  })

  it('Enter submits the email and password', async () => {
    await fillIn()
    expect(supabase.auth.signInWithPassword).toHaveBeenCalledWith({
      email: 'alex.rivera@example.com',
      password: 'secret',
    })
  })

  it('while checking, the button is disabled and reads "Signing in…"', async () => {
    let finish!: () => void
    supabase.auth.signInWithPassword.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = () => resolve({ data: { session: null }, error: fake.signInError })
        }),
    )
    fake.signInError = new AuthApiError('Invalid login credentials', 400, 'invalid_credentials')
    await fillIn()
    expect(screen.getByRole('button', { name: 'Signing in…' })).toBeDisabled()
    finish()
    expect(await screen.findByRole('button', { name: 'Sign in' })).toBeEnabled()
  })

  it.each<[string, AuthError, string]>([
    ['wrong credentials', new AuthApiError('Invalid login credentials', 400, 'invalid_credentials'), WRONG_CREDENTIALS],
    ['too many tries', new AuthApiError('Request rate limit reached', 429, 'over_request_rate_limit'), TOO_MANY_TRIES],
    ['no connection', new AuthRetryableFetchError('Failed to fetch', 0), NO_CONNECTION],
    ['Supabase down', new AuthRetryableFetchError('Service Unavailable', 503), NO_CONNECTION],
  ])('%s shows its message in an alert and keeps the email', async (_, error, message) => {
    fake.signInError = error
    await fillIn()
    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    expect(screen.getByLabelText('Email')).toHaveValue('alex.rivera@example.com')
  })

  it('a rate limit without its code still says too many tries', async () => {
    fake.signInError = new AuthApiError('Too Many Requests', 429, undefined)
    await fillIn()
    expect(await screen.findByRole('alert')).toHaveTextContent(TOO_MANY_TRIES)
  })

  it('a client that throws is treated as no connection', async () => {
    supabase.auth.signInWithPassword.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    await fillIn()
    expect(await screen.findByRole('alert')).toHaveTextContent(NO_CONNECTION)
  })

  it('shows why the session ended', async () => {
    render(<SignIn reason="Your session has ended. Sign in again." />)
    expect(screen.getByRole('alert')).toHaveTextContent('Your session has ended. Sign in again.')
  })
})
