import type { ReactNode } from 'react'
import { useSession } from './session'
import { SignIn } from './SignIn'

/**
 * Signed out, every address shows the sign-in screen and nothing else (R80); the address is left
 * alone, so signing in shows the page that was asked for. While a saved session is being checked
 * only the page background shows, so the sign-in screen never flashes up for someone signed in.
 */
export function AuthGate({ children }: { children: ReactNode }) {
  const session = useSession()
  if (session.status === 'checking') return null
  if (session.status === 'signedOut') return <SignIn reason={session.reason} />
  return children
}
