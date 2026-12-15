// npm run check: every check in turn, then a summary. Fails if any check fails.
// npm run check:quick (--quick) does the same without the end-to-end tests.
import { spawnSync } from 'node:child_process'

const quick = process.argv.includes('--quick')

const steps = [
  ['Prettier (frontend)', 'npx prettier --check frontend e2e scripts playwright.config.ts eslint.config.mjs'],
  ['ESLint (frontend)', 'npx eslint --max-warnings 0 .'],
  ['ruff format (backend)', 'uv run ruff format --check backend'],
  ['ruff check (backend)', 'uv run ruff check backend'],
  ['tsc (frontend)', 'npm run typecheck -w frontend'],
  ['ty (backend)', 'uv run ty check'],
  ['gitleaks (secrets)', 'node scripts/check-secrets.mjs'],
  ['Script tests', 'node --test scripts/env.test.mjs'],
  ['Backend unit tests, coverage ≥ 80%', 'npm run test:backend'],
  ['Frontend unit tests, coverage ≥ 80%', 'npm run test:frontend'],
  ...(quick
    ? []
    : [
        ['Screenshot baselines for Mac and Linux', 'node scripts/check-baselines.mjs'],
        ['End-to-end tests', 'npm run test:e2e'],
      ]),
]

const results = []
for (const [name, command] of steps) {
  console.log(`\n━━ ${name}: ${command}`)
  const started = Date.now()
  const { status } = spawnSync(command, { stdio: 'inherit', shell: true })
  results.push({ name, ok: status === 0, seconds: ((Date.now() - started) / 1000).toFixed(1) })
}

console.log(`\n━━ npm run ${quick ? 'check:quick' : 'check'}`)
for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name} (${r.seconds}s)`)
const failed = results.filter((r) => !r.ok)
if (quick) console.log('(End-to-end tests left out: run npm run check for those.)')
console.log(
  failed.length ? `\n${failed.length} of ${results.length} checks failed.` : `\nAll ${results.length} checks passed.`,
)
process.exit(failed.length ? 1 : 0)
