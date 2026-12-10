// Every Playwright screenshot baseline must exist for both platforms the tests run on: Mac
// (where they're written) and Linux (GitHub's CI runner). A baseline committed for one platform
// only passes locally and fails in CI, so this catches it before a push.
import { readdirSync } from 'node:fs'
import { join } from 'node:path'

const PLATFORMS = ['darwin', 'linux']
const E2E = 'e2e'

const snapshotDirs = readdirSync(E2E, { withFileTypes: true })
  .filter((e) => e.isDirectory() && e.name.endsWith('-snapshots'))
  .map((e) => join(E2E, e.name))

const missing = snapshotDirs.flatMap((dir) => {
  const files = new Set(readdirSync(dir))
  const names = [...files].flatMap((f) => {
    const m = f.match(new RegExp(`^(.*)-(${PLATFORMS.join('|')})\\.png$`))
    return m ? [m[1]] : []
  })
  return [...new Set(names)].flatMap((name) =>
    PLATFORMS.filter((p) => !files.has(`${name}-${p}.png`)).map((p) => join(dir, `${name}-${p}.png`)),
  )
})

if (missing.length) {
  console.error(
    [
      'Screenshot baselines are missing for a platform:',
      ...missing.map((f) => `  ${f}`),
      'Take the Linux ones from a CI run (Playwright writes a missing baseline as the actual image',
      'in the uploaded report), from code that looks the way the baseline should prove.',
    ].join('\n'),
  )
  process.exit(1)
}
console.log(`Screenshot baselines: every one exists for ${PLATFORMS.join(' and ')}.`)
