import { defineConfig } from '@playwright/test'
import path from 'node:path'
import { E2E_AUTH_PORT } from './e2e/auth-standin'
import { AUTH_URL, SIGNED_IN_AS_ALEX } from './e2e/helpers'
import { E2E_TODAY } from './e2e/today'

// The tests run their own backend, frontend and stand-in for Supabase Auth on their own ports, with
// their own database, so they never touch your data, Supabase, or a dev server you have running.
const API_PORT = '8100'
const WEB_PORT = '5180'
const TEST_DB = path.join(__dirname, 'e2e', '.data', 'e2e.db')
// A clean environment: never .env, and none of the real settings even if your shell has them
// (the same names scripts/env.mjs --clean removes).
const REAL_SETTINGS = ['DATABASE_URL', 'SUPABASE_URL', 'SUPABASE_PUBLISHABLE_KEY', 'ACCOUNTABLE_DB']
const clean = Object.fromEntries(
  Object.entries(process.env).filter((entry): entry is [string, string] => {
    const [name, value] = entry
    return value !== undefined && !REAL_SETTINGS.includes(name)
  }),
)
// ACCOUNTABLE_TODAY fixes the backend's "today", so the seeded data is the same on any day. The
// publishable key is made up: the stand-in takes any.
const env: Record<string, string> = {
  ...clean,
  ACCOUNTABLE_DB: TEST_DB,
  ACCOUNTABLE_TODAY: E2E_TODAY,
  API_PORT,
  WEB_PORT,
  AUTH_PORT: String(E2E_AUTH_PORT),
  SUPABASE_URL: AUTH_URL,
  SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_e2e_standin_not_a_real_key',
}
const LIGHT_SCREENSHOTS = /light-screenshots\.spec\.ts/

export default defineConfig({
  testDir: './e2e',
  // One worker: the specs share one database, and the dashboard figures depend on all of it.
  workers: 1,
  fullyParallel: false,
  retries: 0,
  timeout: 30_000,
  expect: { timeout: 5_000 },
  // In CI, also write an HTML report to playwright-report/, which the workflow uploads when the run fails.
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL: `http://127.0.0.1:${WEB_PORT}`,
    channel: 'chrome',
    viewport: { width: 1440, height: 900 },
    trace: 'retain-on-failure',
  },
  projects: [
    // Signs in through the screen once; the other projects start from its saved session.
    { name: 'setup', testMatch: /auth\.setup\.ts/ },
    // Light mode compared with baselines taken before dark mode existed (R9). It runs next,
    // on the freshly seeded database, before the other specs change the data.
    {
      name: 'light-screenshots',
      testMatch: LIGHT_SCREENSHOTS,
      dependencies: ['setup'],
      use: { storageState: SIGNED_IN_AS_ALEX },
    },
    {
      name: 'e2e',
      testIgnore: LIGHT_SCREENSHOTS,
      dependencies: ['light-screenshots'],
      use: { storageState: SIGNED_IN_AS_ALEX },
    },
  ],
  webServer: [
    {
      name: 'auth',
      command: 'node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON e2e/auth-standin.ts',
      url: `${AUTH_URL}/auth/v1/.well-known/jwks.json`,
      env,
      reuseExistingServer: false,
      timeout: 30_000,
    },
    {
      name: 'api',
      // Reset the test database to the sample data, then serve it. /api/meta answers 401 signed
      // out, which Playwright counts as up (anything below 404).
      command: `uv run python -m accountable.seed && uv run uvicorn accountable.main:app --host 127.0.0.1 --port ${API_PORT}`,
      url: `http://127.0.0.1:${API_PORT}/api/meta`,
      env,
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      name: 'web',
      // --bypass-lock lets this run beside your own `npm run dev` (Vite allows one per project otherwise).
      command: 'npm run dev -w frontend -- --bypass-lock',
      url: `http://127.0.0.1:${WEB_PORT}`,
      env,
      reuseExistingServer: false,
      timeout: 60_000,
    },
  ],
})
