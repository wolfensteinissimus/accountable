import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'

// Colors live in one place, as tokens (spec §5.1).
const SRC = resolve(__dirname, '..')
const RAW_COLOR = /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b|\b(?:rgba?|hsla?)\(/

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name)
    if (e.isDirectory()) return sourceFiles(path)
    return /\.(ts|tsx|css)$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [path] : []
  })
}

describe('colors live only in tokens.css', () => {
  it('has no raw color anywhere else in the app', () => {
    const offenders = sourceFiles(SRC)
      .filter((f) => !f.endsWith('tokens.css'))
      .flatMap((f) =>
        readFileSync(f, 'utf8')
          .split('\n')
          .flatMap((line, i) => (RAW_COLOR.test(line) ? [`${relative(SRC, f)}:${i + 1}: ${line.trim()}`] : [])),
      )
    expect(offenders).toEqual([])
  })
  it('the scan catches hex, rgb and hsl colors but not ids', () => {
    expect(['#fff', '#073B4C', 'rgba(0,0,0,.1)', 'hsl(0, 0%, 9%)'].every((s) => RAW_COLOR.test(s))).toBe(true)
    expect(['#root', 'url(#revenueFill)', 'var(--ink)'].some((s) => RAW_COLOR.test(s))).toBe(false)
  })
  it('only tokens.css knows about modes', () => {
    const others = sourceFiles(SRC).filter((f) => f.endsWith('.css') && !f.endsWith('tokens.css'))
    expect(others.filter((f) => readFileSync(f, 'utf8').includes('data-theme'))).toEqual([])
  })
})
