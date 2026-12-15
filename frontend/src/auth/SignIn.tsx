import { useState, type FormEvent } from 'react'
import { isAuthError, isAuthRetryableFetchError } from '@supabase/supabase-js'
import { supabase } from './supabase'
import './SignIn.css'

export const WRONG_CREDENTIALS = "That email and password don't match. Check them and try again."
export const TOO_MANY_TRIES = 'Too many tries. Wait a few minutes and try again.'
export const NO_CONNECTION = "Couldn't reach the sign-in service. Check your internet connection and try again."

/** Why signing in failed, in the words of R81. It never says which of the two was wrong. */
function failureMessage(error: unknown): string {
  if (!isAuthError(error) || isAuthRetryableFetchError(error)) return NO_CONNECTION
  if (error.status === 429 || error.code === 'over_request_rate_limit') return TOO_MANY_TRIES
  return WRONG_CREDENTIALS
}

/** The sign-in screen (sign-in.md §5.5). Signing in leaves the address alone, so the page asked for opens (R80). */
export function SignIn({ reason }: { reason?: string }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const message = error ?? reason

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
      if (error) setError(failureMessage(error))
    } catch (err) {
      setError(failureMessage(err))
    }
    setBusy(false)
  }

  return (
    <main className="sign-in">
      <div className="panel sign-in-panel">
        <div className="sign-in-mark" aria-hidden>
          A
        </div>
        <h1>Sign in to Accountable</h1>
        <form className="sign-in-form" onSubmit={submit}>
          <div className="field">
            <label htmlFor="sign-in-email">Email</label>
            <input
              id="sign-in-email"
              type="email"
              name="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="sign-in-password">Password</label>
            <input
              id="sign-in-password"
              type="password"
              name="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          <div role="alert" className="sign-in-error">
            {message}
          </div>
          <button type="submit" className="btn sign-in-submit" disabled={busy}>
            {busy ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
        <p className="muted small">Need an account? Ask the person who runs Accountable for your team.</p>
      </div>
    </main>
  )
}
