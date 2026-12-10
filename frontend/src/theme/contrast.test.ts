import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

// Text contrast in both modes (spec §5.1), read straight from tokens.css.
const css = readFileSync(resolve(__dirname, 'tokens.css'), 'utf8')

type Rgba = [number, number, number, number]

function block(selector: string): Record<string, string> {
  const start = css.indexOf(`${selector} {`)
  if (start < 0) throw new Error(`no ${selector} block in tokens.css`)
  const body = css.slice(start, css.indexOf('\n}', start))
  return Object.fromEntries([...body.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]))
}

const LIGHT = block(':root')
const DARK = { ...LIGHT, ...block(":root[data-theme='dark']") }

/** A token's color in a mode, following var() references. */
function color(mode: Record<string, string>, name: string): Rgba {
  const value = mode[`--${name}`]
  if (!value) throw new Error(`token --${name} not found`)
  const ref = value.match(/^var\(--([\w-]+)\)$/)
  if (ref) return color(mode, ref[1])
  const hex = value.match(/^#([0-9a-f]{6})$/i)
  if (hex) return [0, 2, 4].map((i) => parseInt(hex[1].slice(i, i + 2), 16)).concat(1) as Rgba
  const rgba = value.match(/^rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)$/)
  if (rgba) return rgba.slice(1).map(Number) as Rgba
  throw new Error(`can't read --${name}: ${value}`)
}

/** A translucent color blended over an opaque background. */
function over([r, g, b, a]: Rgba, [br, bg, bb]: Rgba): Rgba {
  return [r * a + br * (1 - a), g * a + bg * (1 - a), b * a + bb * (1 - a), 1]
}

function luminance([r, g, b]: Rgba): number {
  const [lr, lg, lb] = [r, g, b]
    .map((x) => x / 255)
    .map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4))
  return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb
}

function contrast(mode: Record<string, string>, text: string, background: string): number {
  const bg = color(mode, background)
  const [hi, lo] = [luminance(over(color(mode, text), bg)), luminance(bg)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

const TEXT = ['ink', 'primary-text', 'secondary-text', 'info-text', 'alert-text']

describe('light mode: text tokens reach 4.5:1 on the panels', () => {
  it.each(TEXT)('--%s on --panel', (name) => {
    expect(contrast(LIGHT, name, 'panel')).toBeGreaterThanOrEqual(4.5)
  })
})

describe('dark mode: text tokens reach 4.5:1 on the panels and the page', () => {
  const cases = [...TEXT, 'ink-muted'].flatMap((name) => [
    [name, 'panel'],
    [name, 'bg'],
  ])
  it.each(cases)('--%s on --%s', (name, background) => {
    expect(contrast(DARK, name, background)).toBeGreaterThanOrEqual(4.5)
  })
  it('the page and the panels are the brand dark colors', () => {
    expect(DARK['--bg']).toBe('#04232e')
    expect(DARK['--panel']).toBe('#000000')
  })
})

describe('text on fills reaches 4.5:1 in both modes', () => {
  const pairs = [
    ['on-fill', 'primary'],
    ['on-fill', 'secondary'],
    ['on-fill', 'tertiary'],
    ['on-fill', 'stage-new'],
    ['lost-text', 'stage-lost'],
  ]
  const cases = (['light', 'dark'] as const).flatMap((m) => pairs.map(([text, fill]) => [m, text, fill]))
  it.each(cases)('%s: --%s on --%s', (m, text, fill) => {
    expect(contrast(m === 'dark' ? DARK : LIGHT, text, fill)).toBeGreaterThanOrEqual(4.5)
  })
})

describe('the dark block only overrides tokens light mode has', () => {
  it('introduces no token of its own', () => {
    const extra = Object.keys(block(":root[data-theme='dark']")).filter((k) => !(k in LIGHT))
    expect(extra).toEqual([])
  })
  it('sets the dark color scheme', () => {
    expect(css).toMatch(/:root\[data-theme='dark'\] \{\s*color-scheme: dark;/)
  })
})
