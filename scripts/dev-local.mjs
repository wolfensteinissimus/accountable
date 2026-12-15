// npm run dev:local: the app without Supabase (architecture.md §1, Commands). A fresh SQLite file
// with the sample data, the tests' stand-in for Supabase Auth, and the backend and frontend
// pointed at it. Never reads .env, and removes the real settings, so it can't reach the team's data.
//
// Run through `node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON`, since it imports the stand-in's
// TypeScript directly.
import { spawn } from 'node:child_process'
import { rmSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { STANDIN_PASSWORD, STANDIN_PEOPLE, startAuthStandin } from '../e2e/auth-standin.ts'
import { REAL_SETTINGS } from './env.mjs'

const AUTH_PORT = 54321
// A made-up key: the stand-in doesn't check it, and it's never a real one.
const PUBLISHABLE_KEY = 'sb_publishable_dev_local_made_up'
const DB = fileURLToPath(new URL('../e2e/.data/dev-local.db', import.meta.url))

for (const suffix of ['', '-journal', '-wal', '-shm']) rmSync(DB + suffix, { force: true })

const standin = await startAuthStandin(AUTH_PORT)

const env = { ...process.env }
for (const name of REAL_SETTINGS) delete env[name]
Object.assign(env, { ACCOUNTABLE_DB: DB, SUPABASE_URL: standin.url, SUPABASE_PUBLISHABLE_KEY: PUBLISHABLE_KEY })

console.log(
  [
    '',
    'Accountable without Supabase: a fresh copy of the sample data, signed in through a stand-in.',
    '  Open      http://127.0.0.1:5173',
    ...STANDIN_PEOPLE.map((person) => `  Sign in   ${person.email}`),
    `  Password  ${STANDIN_PASSWORD}`,
    '',
  ].join('\n'),
)

const servers = spawn('concurrently --kill-others -n api,web -c cyan,green npm:dev:backend npm:dev:frontend', {
  stdio: 'inherit',
  shell: true,
  env,
})
// Ctrl-C reaches the servers from the terminal; this waits for them to stop, then stops the stand-in.
process.on('SIGINT', () => {})
process.on('SIGTERM', () => servers.kill('SIGTERM'))
servers.on('exit', async (code) => {
  await standin.close()
  process.exit(code ?? 0)
})
