/** Typed JSON fetch for the backend under /api. Errors carry the status and FastAPI's detail. */
export class ApiError extends Error {
  constructor(
    public status: number,
    public detail: unknown,
  ) {
    super(typeof detail === 'string' ? detail : `Request failed (${status})`)
  }
  /** Field errors from a 422, keyed by field name. */
  fieldErrors(): Record<string, string> {
    const out: Record<string, string> = {}
    if (this.status === 422 && Array.isArray(this.detail)) {
      for (const e of this.detail as { loc?: unknown[]; msg?: string }[]) {
        const field = e.loc?.[e.loc.length - 1]
        if (typeof field === 'string' && e.msg) out[field] = e.msg.replace(/^Value error, /, '')
      }
    }
    return out
  }
}

/** How requests are signed in: set by the session (auth/session.tsx), so this module knows nothing of Supabase. */
export interface RequestAuth {
  /** The current access token, renewed first if it has expired. */
  token: () => Promise<string | null>
  /** Called when the API answers 401: the session has ended (R84). */
  onUnauthorized: () => void
}

let auth: RequestAuth | null = null

export function setRequestAuth(next: RequestAuth | null) {
  auth = next
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = {}
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  const token = await auth?.token()
  if (token) headers.Authorization = `Bearer ${token}`
  const res = await fetch(`/api${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (res.status === 401) auth?.onUnauthorized()
  if (res.status === 204) return undefined as T
  const data = await res.json().catch(() => null)
  if (!res.ok) throw new ApiError(res.status, data?.detail ?? data)
  return data as T
}

export const api = {
  get: <T>(path: string) => request<T>('GET', path),
  post: <T>(path: string, body?: unknown) => request<T>('POST', path, body ?? {}),
  put: <T>(path: string, body: unknown) => request<T>('PUT', path, body),
  patch: <T>(path: string, body: unknown) => request<T>('PATCH', path, body),
  del: (path: string) => request<void>('DELETE', path),
}
