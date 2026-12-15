import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { api, setRequestAuth } from '../api/client'
import { supabase } from './supabase'

export const SESSION_ENDED = 'Your session has ended. Sign in again.'

/** Where the person stands: a saved session is being checked, they're signed out (maybe with a reason), or in. */
export type Session =
  { status: 'checking' } | { status: 'signedOut'; reason?: string } | { status: 'signedIn'; token: string }

/** The person signed in, from `GET /api/me`. */
export interface Me {
  name: string
  email: string
}

const SessionContext = createContext<Session | null>(null)

/** Ends the session in this browser. Set while a SessionProvider is mounted, so `signOut()` can be called anywhere. */
let endSession: ((reason?: string) => Promise<void>) | null = null

/**
 * Follows Supabase's auth events, so a sign-in or sign-out in another tab reaches this one, and
 * signs every API request with the current token. A sign-out this tab didn't ask for, or a 401
 * from the API, means the session has ended (R84).
 */
export function SessionProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [session, setSession] = useState<Session>({ status: 'checking' })
  const current = useRef<Session>(session)
  // Set while this tab is signing out, with the reason to show afterwards.
  const ending = useRef<{ reason?: string } | null>(null)

  useEffect(() => {
    const apply = (next: Session) => {
      current.current = next
      setSession(next)
    }

    const end = async (reason?: string) => {
      ending.current = { reason }
      try {
        // The local scope removes the session here before calling Supabase, so it works offline
        // and leaves the person's other devices signed in (R85).
        await supabase.auth.signOut({ scope: 'local' })
      } catch {
        // Signed out in this browser all the same.
      } finally {
        ending.current = null
      }
      queryClient.clear()
      apply({ status: 'signedOut', reason })
    }

    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      if (s) return apply({ status: 'signedIn', token: s.access_token })
      queryClient.clear()
      if (event === 'INITIAL_SESSION') {
        if (current.current.status === 'checking') apply({ status: 'signedOut' })
        return
      }
      apply({ status: 'signedOut', reason: ending.current ? ending.current.reason : SESSION_ENDED })
    })

    setRequestAuth({
      token: async () => (await supabase.auth.getSession()).data.session?.access_token ?? null,
      onUnauthorized: () => {
        if (current.current.status === 'signedIn' && !ending.current) void end(SESSION_ENDED)
      },
    })
    endSession = end

    return () => {
      data.subscription.unsubscribe()
      setRequestAuth(null)
      if (endSession === end) endSession = null
    }
  }, [queryClient])

  return <SessionContext.Provider value={session}>{children}</SessionContext.Provider>
}

export function useSession(): Session {
  const session = useContext(SessionContext)
  if (!session) throw new Error('useSession() needs a SessionProvider')
  return session
}

/** The person signed in: their name and email, worked out by the backend (R87). */
export function useMe() {
  const signedIn = useSession().status === 'signedIn'
  return useQuery({ queryKey: ['me'], queryFn: () => api.get<Me>('/me'), enabled: signedIn, staleTime: Infinity })
}

/** Signs out in this browser and all its tabs, and forgets everything loaded (R85). */
export async function signOut(): Promise<void> {
  if (endSession) return endSession()
  await supabase.auth.signOut({ scope: 'local' })
}
