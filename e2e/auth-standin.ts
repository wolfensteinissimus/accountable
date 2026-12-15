// A stand-in for Supabase Auth, for the end-to-end tests and `npm run dev:local` (testing.md §7).
// It answers only what @supabase/supabase-js v2 calls for password sign-in, renewing the session,
// signing out and getting the person, plus the public key the backend checks tokens with. Its
// answers have Supabase's own shapes. Anything else answers 404 loudly, so a supabase-js upgrade
// that calls something new fails the tests rather than passing by accident.
//
// Run it with `AUTH_PORT=54321 node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON e2e/auth-standin.ts`,
// or import `startAuthStandin`.
// Test-only: `POST /__test/revoke` with `{ "email": ... }` ends that person's sessions (R84).
import { createHash, generateKeyPairSync, randomBytes, randomUUID, sign, type KeyObject } from 'node:crypto'
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'

export type StandinPerson = { id: string; email: string; name: string }

/** The made-up people who can sign in, all with `STANDIN_PASSWORD`. */
export const STANDIN_PEOPLE: readonly StandinPerson[] = [
  { id: '6f1c2a3e-0000-4000-8000-00000000a1e7', email: 'alex.rivera@example.com', name: 'Alex Rivera' },
  { id: '6f1c2a3e-0000-4000-8000-0000000005a3', email: 'sam.okafor@example.com', name: 'Sam Okafor' },
]
export const STANDIN_PASSWORD = 'standin-password'
/** The port the end-to-end tests run it on (playwright.config.ts). */
export const E2E_AUTH_PORT = 8120

const TOKEN_TTL_SECONDS = 3600
// Supabase's errors carry their code in `code` from this API version on; supabase-js asks for it.
const API_VERSION = '2024-01-01'
const CREATED_AT = '2025-01-01T00:00:00.000Z'

type Session = { id: string; person: StandinPerson; refreshToken: string; revoked: boolean }

export type AuthStandin = { url: string; close: () => Promise<void> }

export async function startAuthStandin(port: number, host = '127.0.0.1'): Promise<AuthStandin> {
  const base = `http://${host}:${port}`
  const issuer = `${base}/auth/v1`
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' })
  const jwk = publicKey.export({ format: 'jwk' })
  const kid = createHash('sha256').update(`${jwk.x}.${jwk.y}`).digest('base64url').slice(0, 16)
  const jwks = { keys: [{ ...jwk, kid, alg: 'ES256', use: 'sig', key_ops: ['verify'] }] }

  const sessions = new Map<string, Session>()
  const byRefreshToken = new Map<string, Session>()

  function newRefreshToken(session: Session) {
    byRefreshToken.delete(session.refreshToken)
    session.refreshToken = randomBytes(16).toString('hex')
    byRefreshToken.set(session.refreshToken, session)
  }

  function sessionResponse(session: Session) {
    const iat = Math.floor(Date.now() / 1000)
    const exp = iat + TOKEN_TTL_SECONDS
    const user = userJson(session.person)
    const claims = {
      iss: issuer,
      sub: session.person.id,
      aud: 'authenticated',
      exp,
      iat,
      email: session.person.email,
      phone: '',
      app_metadata: user.app_metadata,
      user_metadata: user.user_metadata,
      role: 'authenticated',
      aal: 'aal1',
      amr: [{ method: 'password', timestamp: iat }],
      session_id: session.id,
      is_anonymous: false,
    }
    return {
      access_token: signJwt({ alg: 'ES256', kid, typ: 'JWT' }, claims, privateKey),
      token_type: 'bearer',
      expires_in: TOKEN_TTL_SECONDS,
      expires_at: exp,
      refresh_token: session.refreshToken,
      user,
    }
  }

  /** The live session behind a request's bearer token, or the error Supabase would give. */
  function bearerSession(req: IncomingMessage): Session | ApiError {
    const token = /^Bearer (.+)$/i.exec(req.headers.authorization ?? '')?.[1]
    if (!token) return apiError(401, 'no_authorization', 'This endpoint requires a Bearer token')
    const claims = readJwtClaims(token)
    if (!claims || claims.iss !== issuer) {
      return apiError(403, 'bad_jwt', 'invalid JWT: unable to parse or verify signature')
    }
    if (typeof claims.exp !== 'number' || claims.exp < Date.now() / 1000) {
      return apiError(
        403,
        'bad_jwt',
        'invalid JWT: unable to parse or verify signature, token has invalid claims: token is expired',
      )
    }
    const session = sessions.get(String(claims.session_id))
    if (!session || session.revoked) {
      return apiError(403, 'session_not_found', 'Session from session_id claim in JWT does not exist')
    }
    return session
  }

  function signIn(body: Record<string, unknown>): Reply {
    const person = STANDIN_PEOPLE.find((p) => p.email === String(body.email ?? '').toLowerCase())
    if (!person || body.password !== STANDIN_PASSWORD) {
      return apiError(400, 'invalid_credentials', 'Invalid login credentials')
    }
    const session: Session = { id: randomUUID(), person, refreshToken: '', revoked: false }
    sessions.set(session.id, session)
    newRefreshToken(session)
    return { status: 200, body: sessionResponse(session) }
  }

  function refresh(body: Record<string, unknown>): Reply {
    const session = byRefreshToken.get(String(body.refresh_token ?? ''))
    if (!session || session.revoked) {
      return apiError(400, 'refresh_token_not_found', 'Invalid Refresh Token: Refresh Token Not Found')
    }
    newRefreshToken(session)
    return { status: 200, body: sessionResponse(session) }
  }

  /** Ends sessions the way Supabase's scopes do: this one, the person's others, or all of theirs. */
  function logOut(req: IncomingMessage, url: URL): Reply {
    const session = bearerSession(req)
    if ('status' in session) return session
    const scope = url.searchParams.get('scope') ?? 'global'
    if (!['global', 'local', 'others'].includes(scope)) {
      return apiError(400, 'validation_failed', 'Unsupported logout scope')
    }
    for (const s of sessions.values()) {
      const ends = scope === 'global' || (scope === 'local') === (s === session)
      if (s.person.id === session.person.id && ends) s.revoked = true
    }
    return { status: 204 }
  }

  /** Test-only: ends every session of the person with this email, as if they ended elsewhere (R84). */
  function revoke(body: Record<string, unknown>): Reply {
    let revoked = 0
    for (const s of sessions.values()) {
      if (s.person.email === body.email && !s.revoked) {
        s.revoked = true
        revoked += 1
      }
    }
    return { status: 200, body: { revoked } }
  }

  const routes: Record<string, (req: IncomingMessage, url: URL) => Reply | Promise<Reply>> = {
    'GET /auth/v1/.well-known/jwks.json': () => ({ status: 200, body: jwks }),
    'POST /auth/v1/token': async (req, url) => {
      const grant = url.searchParams.get('grant_type')
      if (grant === 'password') return signIn(await readJson(req))
      if (grant === 'refresh_token') return refresh(await readJson(req))
      return apiError(400, 'validation_failed', 'unsupported_grant_type')
    },
    'GET /auth/v1/user': (req) => {
      const session = bearerSession(req)
      return 'status' in session ? session : { status: 200, body: userJson(session.person) }
    },
    'POST /auth/v1/logout': logOut,
    'POST /__test/revoke': async (req) => revoke(await readJson(req)),
  }

  async function route(req: IncomingMessage, url: URL): Promise<Reply> {
    const method = req.method ?? 'GET'
    const handler = routes[`${method} ${url.pathname}`]
    if (handler) return handler(req, url)
    console.error(`auth-standin: no route for ${method} ${url.pathname}${url.search}`)
    return apiError(404, 'not_found', `auth-standin has no route for ${method} ${url.pathname}`)
  }

  const server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', base)
    corsHeaders(req, res)
    if (req.method === 'OPTIONS') {
      res.writeHead(204).end()
      return
    }
    route(req, url).then(
      (reply) => send(res, reply),
      (error: unknown) => {
        console.error('auth-standin:', error)
        send(res, apiError(400, 'bad_json', 'Could not parse request body as JSON'))
      },
    )
  })
  await listen(server, port, host)
  return { url: base, close: () => close(server) }
}

type Reply = { status: number; body?: unknown }
type ApiError = Reply & { body: { code: string; message: string } }

/** Supabase's error shape for clients that send `X-Supabase-Api-Version: 2024-01-01`. */
function apiError(status: number, code: string, message: string): ApiError {
  return { status, body: { code, message } }
}

function userJson(person: StandinPerson) {
  return {
    id: person.id,
    aud: 'authenticated',
    role: 'authenticated',
    email: person.email,
    email_confirmed_at: CREATED_AT,
    phone: '',
    confirmed_at: CREATED_AT,
    last_sign_in_at: new Date().toISOString(),
    app_metadata: { provider: 'email', providers: ['email'] },
    user_metadata: { email_verified: true },
    identities: [],
    created_at: CREATED_AT,
    updated_at: CREATED_AT,
    is_anonymous: false,
  }
}

function signJwt(header: object, claims: object, key: KeyObject): string {
  const part = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')
  const input = `${part(header)}.${part(claims)}`
  // JWTs carry ES256 signatures as r||s, not DER.
  const signature = sign('sha256', Buffer.from(input), { key, dsaEncoding: 'ieee-p1363' })
  return `${input}.${signature.toString('base64url')}`
}

/** The claims of a token, without checking its signature: only this stand-in issues them. */
function readJwtClaims(token: string): Record<string, unknown> | null {
  try {
    const claims: unknown = JSON.parse(Buffer.from(token.split('.')[1] ?? '', 'base64url').toString())
    return claims && typeof claims === 'object' ? (claims as Record<string, unknown>) : null
  } catch {
    return null
  }
}

async function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = []
  for await (const chunk of req) chunks.push(chunk as Buffer)
  const text = Buffer.concat(chunks).toString()
  return text ? (JSON.parse(text) as Record<string, unknown>) : {}
}

function corsHeaders(req: IncomingMessage, res: ServerResponse) {
  res.setHeader('Access-Control-Allow-Origin', req.headers.origin ?? '*')
  res.setHeader('Vary', 'Origin')
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS')
  res.setHeader(
    'Access-Control-Allow-Headers',
    req.headers['access-control-request-headers'] ??
      'apikey, authorization, content-type, x-client-info, x-supabase-api-version',
  )
  res.setHeader('Access-Control-Expose-Headers', 'X-Supabase-Api-Version')
  res.setHeader('Access-Control-Max-Age', '600')
}

function send(res: ServerResponse, { status, body }: Reply) {
  res.setHeader('X-Supabase-Api-Version', API_VERSION)
  if (body === undefined) {
    res.writeHead(status).end()
    return
  }
  res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(body))
}

function listen(server: Server, port: number, host: string) {
  return new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(port, host, () => resolve())
  })
}

function close(server: Server) {
  return new Promise<void>((resolve, reject) => {
    server.closeAllConnections()
    server.close((error) => (error ? reject(error) : resolve()))
  })
}

// Run directly with Node. Playwright also imports this file (for the people and the port), compiled
// to CommonJS, so there's no top-level await or import.meta here.
function main() {
  const port = Number(process.env.AUTH_PORT)
  if (!Number.isInteger(port) || port <= 0) {
    console.error('auth-standin: set AUTH_PORT to the port to listen on')
    process.exit(1)
  }
  startAuthStandin(port).then(
    (standin) => {
      console.log(`auth-standin: Supabase Auth stand-in on ${standin.url}`)
      for (const signal of ['SIGINT', 'SIGTERM'] as const) {
        process.on(signal, () => void standin.close().then(() => process.exit(0)))
      }
    },
    (error: unknown) => {
      console.error('auth-standin: could not start:', error)
      process.exit(1)
    },
  )
}

if (/auth-standin\.ts$/.test(process.argv[1] ?? '')) main()
