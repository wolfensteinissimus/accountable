// node --test scripts/env.test.mjs: the settings launcher, run against .env files in temp folders,
// never the real one.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { after, describe, test } from 'node:test'
import { fileURLToPath } from 'node:url'

import { REAL_SETTINGS, parseArgs, prepareEnv } from './env.mjs'

const folders = []
after(() => folders.forEach((folder) => rmSync(folder, { recursive: true, force: true })))

function tempFolder() {
  const folder = mkdtempSync(path.join(tmpdir(), 'accountable-env-'))
  folders.push(folder)
  return folder
}

function envFile(content) {
  const file = path.join(tempFolder(), '.env')
  writeFileSync(file, content)
  return file
}

const SAMPLE = [
  '# Made-up values',
  'DATABASE_URL=postgresql://u:p@db.example.com:5432/postgres',
  'SUPABASE_URL="https://made-up.supabase.co"',
  'SUPABASE_PUBLISHABLE_KEY=sb_publishable_made_up',
  'ACCOUNTABLE_TIMEZONE=Europe/London',
  '',
].join('\n')

describe('parseArgs', () => {
  test('reads --clean, --need and the command after them', () => {
    assert.deepEqual(parseArgs(['--clean', '--need', 'A,B', '--need=C', 'uv', 'run', 'pytest', '--cov']), {
      clean: true,
      need: ['A', 'B', 'C'],
      command: ['uv', 'run', 'pytest', '--cov'],
    })
  })

  test('stops reading options at -- or at the first word of the command', () => {
    assert.deepEqual(parseArgs(['--', '--clean']).command, ['--clean'])
    assert.deepEqual(parseArgs(['npm', '--clean']).command, ['npm', '--clean'])
  })

  test('refuses no command, and --need without names', () => {
    assert.throws(() => parseArgs(['--clean']), /Usage/)
    assert.throws(() => parseArgs(['--need']), /--need takes/)
  })
})

describe('prepareEnv', () => {
  test('reads .env', () => {
    const env = {}
    const missing = prepareEnv({ clean: false, need: [], env, envFile: envFile(SAMPLE) })
    assert.deepEqual(missing, [])
    assert.equal(env.SUPABASE_URL, 'https://made-up.supabase.co')
    assert.equal(env.ACCOUNTABLE_TIMEZONE, 'Europe/London')
  })

  test('a variable already set wins over .env, even when blank', () => {
    const env = { SUPABASE_URL: 'http://127.0.0.1:9999', DATABASE_URL: '' }
    prepareEnv({ clean: false, need: [], env, envFile: envFile(SAMPLE) })
    assert.equal(env.SUPABASE_URL, 'http://127.0.0.1:9999')
    assert.equal(env.DATABASE_URL, '')
  })

  test('names the required settings that are missing or blank', () => {
    const env = { SUPABASE_PUBLISHABLE_KEY: '  ' }
    const need = ['SUPABASE_URL', 'SUPABASE_PUBLISHABLE_KEY', 'ACCOUNTABLE_TIMEZONE']
    const missing = prepareEnv({ clean: false, need, env, envFile: envFile('ACCOUNTABLE_TIMEZONE=UTC\n') })
    assert.deepEqual(missing, ['SUPABASE_URL', 'SUPABASE_PUBLISHABLE_KEY'])
  })

  test('works without a .env file', () => {
    const env = {}
    const missing = prepareEnv({ clean: false, need: ['SUPABASE_URL'], env, envFile: path.join(tempFolder(), '.env') })
    assert.deepEqual(missing, ['SUPABASE_URL'])
    assert.deepEqual(env, {})
  })

  test('--clean removes the four real settings and ignores .env', () => {
    const env = Object.fromEntries(REAL_SETTINGS.map((name) => [name, 'real']))
    env.PATH = '/bin'
    prepareEnv({ clean: true, need: [], env, envFile: envFile(SAMPLE) })
    assert.deepEqual(env, { PATH: '/bin' })
    assert.deepEqual(REAL_SETTINGS.toSorted(), [
      'ACCOUNTABLE_DB',
      'DATABASE_URL',
      'SUPABASE_PUBLISHABLE_KEY',
      'SUPABASE_URL',
    ])
  })
})

describe('running a command', () => {
  // A copy of the launcher in a temp repo, so the .env it finds next to it is a made-up one.
  function tempRepo(dotenv) {
    const root = tempFolder()
    mkdirSync(path.join(root, 'scripts'))
    copyFileSync(fileURLToPath(new URL('./env.mjs', import.meta.url)), path.join(root, 'scripts', 'env.mjs'))
    if (dotenv !== undefined) writeFileSync(path.join(root, '.env'), dotenv)
    return root
  }

  // Runs the launcher with a shell environment that has none of the real settings, plus `extra`.
  function run(root, args, extra = {}) {
    const env = { ...process.env, ...extra }
    for (const name of REAL_SETTINGS) if (!(name in extra)) delete env[name]
    return spawnSync(process.execPath, [path.join(root, 'scripts', 'env.mjs'), ...args], {
      cwd: root,
      env,
      encoding: 'utf8',
    })
  }

  const PRINT = ['node', '-e', 'console.log(JSON.stringify(process.env))']

  test('the command sees .env, with the shell environment winning', () => {
    const root = tempRepo(SAMPLE)
    const result = run(root, ['--need', 'SUPABASE_URL', ...PRINT], { SUPABASE_URL: 'http://127.0.0.1:9999' })
    assert.equal(result.status, 0, result.stderr)
    const seen = JSON.parse(result.stdout)
    assert.equal(seen.SUPABASE_URL, 'http://127.0.0.1:9999')
    assert.equal(seen.SUPABASE_PUBLISHABLE_KEY, 'sb_publishable_made_up')
  })

  test('a missing setting is named and the command does not run', () => {
    const root = tempRepo('SUPABASE_URL=https://made-up.supabase.co\n')
    const marker = path.join(root, 'ran')
    const command = ['node', '-e', `require('fs').writeFileSync(${JSON.stringify(marker)}, '')`]
    const result = run(root, ['--need', 'SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY', ...command])
    assert.equal(result.status, 1)
    assert.match(result.stderr, /Missing setting: SUPABASE_PUBLISHABLE_KEY\./)
    assert.doesNotMatch(result.stderr, /SUPABASE_URL/)
    assert.equal(existsSync(marker), false)
  })

  test('--clean hides the real settings from the shell and .env', () => {
    const root = tempRepo(SAMPLE)
    const shell = Object.fromEntries(REAL_SETTINGS.map((name) => [name, 'real']))
    const result = run(root, ['--clean', ...PRINT], { ...shell, ACCOUNTABLE_TODAY: '2026-06-15' })
    assert.equal(result.status, 0, result.stderr)
    const seen = JSON.parse(result.stdout)
    for (const name of REAL_SETTINGS) assert.equal(seen[name], undefined, name)
    assert.equal(seen.ACCOUNTABLE_TIMEZONE, undefined)
    assert.equal(seen.ACCOUNTABLE_TODAY, '2026-06-15')
  })

  test("passes on the command's exit code and arguments with spaces", () => {
    const root = tempRepo()
    const result = run(root, ['node', '-e', 'console.log(process.argv[1]); process.exit(3)', 'two words'])
    assert.equal(result.status, 3)
    assert.equal(result.stdout.trim(), 'two words')
  })
})

describe("package.json's commands", () => {
  const { scripts } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))

  test('the tests run with a clean environment', () => {
    for (const name of ['test:backend', 'test:frontend', 'test:e2e']) {
      assert.match(scripts[name], /^node scripts\/env\.mjs --clean /, name)
    }
  })

  test('each command checks the settings it needs (§1)', () => {
    const needs = (name) => parseArgs(scripts[name].split(' ').slice(2)).need.toSorted()
    assert.deepEqual(needs('dev'), ['SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_URL'])
    assert.deepEqual(needs('build'), ['SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_URL'])
    assert.deepEqual(needs('start'), ['DATABASE_URL', 'SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_URL'])
    assert.deepEqual(needs('seed'), [])
  })
})
