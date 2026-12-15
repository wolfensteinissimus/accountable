// Runs a command with the app's settings (spec §1, Settings).
//
//   node scripts/env.mjs [--need NAME,NAME] <command…>   loads .env at the repo root, then runs the command
//   node scripts/env.mjs --clean <command…>              removes the real settings and skips .env (the tests)
//
// A variable already set in the environment wins over .env. With --need, the command doesn't run
// if one of those settings is missing, and the missing one is named.
import { spawn } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { parseEnv } from 'node:util'

// The settings that would point the app at the team's own data or Supabase.
export const REAL_SETTINGS = ['DATABASE_URL', 'SUPABASE_URL', 'SUPABASE_PUBLISHABLE_KEY', 'ACCOUNTABLE_DB']

const ENV_FILE = fileURLToPath(new URL('../.env', import.meta.url))

const USAGE = 'Usage: node scripts/env.mjs [--clean] [--need NAME,NAME] <command…>'

/** Reads the options in front of the command. Throws with the usage line if there's no command. */
export function parseArgs(argv) {
  const options = { clean: false, need: [], command: [] }
  let i = 0
  for (; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--clean') options.clean = true
    else if (arg === '--need') options.need.push(...splitNames(argv[++i]))
    else if (arg.startsWith('--need=')) options.need.push(...splitNames(arg.slice('--need='.length)))
    else if (arg === '--') {
      i++
      break
    } else break
  }
  options.command = argv.slice(i)
  if (options.command.length === 0) throw new Error(USAGE)
  return options
}

function splitNames(value) {
  if (!value) throw new Error(`--need takes the names of settings. ${USAGE}`)
  return value
    .split(',')
    .map((name) => name.trim())
    .filter(Boolean)
}

/**
 * Prepares `env` in place: with `clean`, removes the real settings; otherwise adds the values in
 * `envFile`, if it exists, that aren't already set (the rule `process.loadEnvFile` follows; this
 * uses the same parser, so it can fill an object other than process.env). Returns the names in
 * `need` that are still missing or blank.
 */
export function prepareEnv({ clean, need, env = process.env, envFile = ENV_FILE }) {
  if (clean) {
    for (const name of REAL_SETTINGS) delete env[name]
  } else if (existsSync(envFile)) {
    for (const [name, value] of Object.entries(parseEnv(readFileSync(envFile, 'utf8')))) {
      if (!(name in env)) env[name] = value
    }
  }
  return need.filter((name) => !env[name]?.trim())
}

// Quotes an argument for the shell only when it needs it, so `npm run` scripts can pass
// arguments with spaces through.
function shellArg(arg) {
  return /^[\w@%+=:,./-]+$/.test(arg) ? arg : JSON.stringify(arg)
}

function main() {
  let options
  try {
    options = parseArgs(process.argv.slice(2))
  } catch (error) {
    console.error(error.message)
    process.exit(2)
  }
  const missing = prepareEnv(options)
  if (missing.length) {
    const what = missing.length === 1 ? 'setting' : 'settings'
    console.error(`Missing ${what}: ${missing.join(', ')}. Set it in .env at the repo root (see .env.example).`)
    process.exit(1)
  }

  // Through the shell, so `uv`, `npm` and `npx` resolve on Windows too.
  const child = spawn(options.command.map(shellArg).join(' '), { stdio: 'inherit', shell: true })
  // Ctrl-C reaches the child from the terminal itself; other stop signals are passed on.
  process.on('SIGINT', () => {})
  for (const signal of ['SIGTERM', 'SIGHUP']) process.on(signal, () => child.kill(signal))
  child.on('exit', (code, signal) => process.exit(code ?? (signal ? 1 : 0)))
}

if (import.meta.main) main()
