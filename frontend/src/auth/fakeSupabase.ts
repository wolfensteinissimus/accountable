import { vi } from 'vitest'
import type { AuthChangeEvent, AuthError } from '@supabase/supabase-js'

/**
 * A stand-in for the Supabase client in the unit tests, which never reach Supabase. Use it with
 * `vi.mock('./supabase', () => import('./fakeSupabase'))` and call `fake.reset()` before each test.
 */
type FakeSession = { access_token: string }
type Listener = (event: AuthChangeEvent, session: FakeSession | null) => void
type SignInResult = { data: { session: FakeSession | null }; error: AuthError | null }

const listeners = new Set<Listener>()

export const fake = {
  /** The session saved in the browser, if any. */
  saved: null as FakeSession | null,
  /** Hold back the first event, so a test can see the `checking` state. */
  holdInitial: false,
  held: [] as (() => void)[],
  /** What the next sign-in gives: an error, or a session with this token. */
  signInError: null as AuthError | null,
  signInToken: 'token-after-sign-in',
  /** Make sign-out fail the way it does offline, after removing the local session. */
  signOutError: null as AuthError | null,

  reset() {
    listeners.clear()
    this.saved = null
    this.holdInitial = false
    this.held = []
    this.signInError = null
    this.signInToken = 'token-after-sign-in'
    this.signOutError = null
    vi.clearAllMocks()
  },
  /** Let the held first event through. */
  release() {
    this.held.splice(0).forEach((f) => f())
  },
  /** An auth event, as from another tab or a renewal. */
  emit(event: AuthChangeEvent, session: FakeSession | null) {
    this.saved = session
    listeners.forEach((l) => l(event, session))
  },
}

export const supabase = {
  auth: {
    onAuthStateChange: vi.fn((callback: Listener) => {
      listeners.add(callback)
      const initial = () => callback('INITIAL_SESSION', fake.saved)
      if (fake.holdInitial) fake.held.push(initial)
      else queueMicrotask(initial)
      return { data: { subscription: { unsubscribe: () => listeners.delete(callback) } } }
    }),
    getSession: vi.fn(async () => ({ data: { session: fake.saved }, error: null })),
    signInWithPassword: vi.fn<(credentials: { email: string; password: string }) => Promise<SignInResult>>(async () => {
      if (fake.signInError) return { data: { session: null }, error: fake.signInError }
      fake.emit('SIGNED_IN', { access_token: fake.signInToken })
      return { data: { session: fake.saved }, error: null }
    }),
    signOut: vi.fn<(options?: { scope?: 'global' | 'local' | 'others' }) => Promise<{ error: AuthError | null }>>(
      async () => {
        fake.emit('SIGNED_OUT', null)
        return { error: fake.signOutError }
      },
    ),
  },
}
