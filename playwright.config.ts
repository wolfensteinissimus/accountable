import { defineConfig } from '@playwright/test'
import path from 'node:path'
import { E2E_TODAY } from './e2e/today'

// The tests run their own backend and frontend on their own ports, with their own
// database, so they never touch your data or a dev server you have running.
const API_PORT = '8100'
const WEB_PORT = '5180'
const TEST_DB = path.join(__dirname, 'e2e', '.data', 'e2e.db')
// ACCOUNTABLE_TODAY fixes the backend's "today", so the seeded data is the same on any day.
const env = { ...process.env, ACCOUNTABLE_DB: TEST_DB, ACCOUNTABLE_TODAY: E2E_TODAY, API_PORT, WEB_PORT } as Record<
  string,
  string
>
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
    // Light mode compared with baselines taken before dark mode existed (R9). It runs first,
    // on the freshly seeded database, before the other specs change the data.
    { name: 'light-screenshots', testMatch: LIGHT_SCREENSHOTS },
    { name: 'e2e', testIgnore: LIGHT_SCREENSHOTS, dependencies: ['light-screenshots'] },
  ],
  webServer: [
    {
      name: 'api',
      // Reset the test database to the sample data, then serve it.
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
