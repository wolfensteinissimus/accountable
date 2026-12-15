import { afterEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { act, renderHook } from '@testing-library/react'

const KEY = 'accountable-theme'

// The inline script from index.html, which applies the theme before the first paint.
const html = readFileSync(resolve(__dirname, '../../index.html'), 'utf8')
const inline = html.match(/<script>([\s\S]*?)<\/script>/)![1]

const theme = () => document.documentElement.dataset.theme ?? null

/** A device whose dark setting the test controls, standing in for matchMedia. */
function fakeDevice(dark: boolean) {
  const state = { dark }
  const listeners = new Set<() => void>()
  const query = {
    get matches() {
      return state.dark
    },
    addEventListener: (_: string, l: () => void) => listeners.add(l),
    removeEventListener: (_: string, l: () => void) => listeners.delete(l),
  }
  vi.stubGlobal(
    'matchMedia',
    vi.fn((q: string) => {
      expect(q).toBe('(prefers-color-scheme: dark)')
      return query
    }),
  )
  return {
    set(next: boolean) {
      state.dark = next
      listeners.forEach((l) => l())
    },
  }
}

/** Loads mode.ts afresh, as a page load would, after index.html's inline script has run. */
async function load() {
  new Function(inline)()
  vi.resetModules()
  return import('./mode')
}

afterEach(() => {
  localStorage.clear()
  delete document.documentElement.dataset.theme
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('the stored choice (R8)', () => {
  it('is System when nothing is stored', async () => {
    fakeDevice(false)
    const mode = await load()
    expect(mode.currentChoice()).toBe('system')
  })
  it('is System for a value it does not recognise', async () => {
    fakeDevice(true)
    localStorage.setItem(KEY, 'purple')
    const mode = await load()
    expect(mode.currentChoice()).toBe('system')
    expect(theme()).toBe('dark')
  })
  it('keeps a stored light or dark', async () => {
    fakeDevice(true)
    localStorage.setItem(KEY, 'light')
    let mode = await load()
    expect(mode.currentChoice()).toBe('light')
    expect(theme()).toBeNull()

    fakeDevice(false)
    localStorage.setItem(KEY, 'dark')
    mode = await load()
    expect(mode.currentChoice()).toBe('dark')
    expect(theme()).toBe('dark')
  })
  it('is System when storage cannot be read', async () => {
    fakeDevice(true)
    localStorage.setItem(KEY, 'light')
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    const mode = await load()
    expect(mode.currentChoice()).toBe('system')
    expect(theme()).toBe('dark')
  })
})

describe("index.html's inline script, before the first paint (R8)", () => {
  const run = () => {
    delete document.documentElement.dataset.theme
    new Function(inline)()
    return theme()
  }
  it('follows the device when nothing is stored, or System is', () => {
    const device = fakeDevice(true)
    expect(run()).toBe('dark')
    localStorage.setItem(KEY, 'system')
    expect(run()).toBe('dark')
    device.set(false)
    expect(run()).toBeNull()
  })
  it('keeps a stored light or dark whatever the device', () => {
    fakeDevice(true)
    localStorage.setItem(KEY, 'light')
    expect(run()).toBeNull()
    fakeDevice(false)
    localStorage.setItem(KEY, 'dark')
    expect(run()).toBe('dark')
  })
  it('treats an unrecognised value, or unreadable storage, as System', () => {
    fakeDevice(true)
    localStorage.setItem(KEY, 'purple')
    expect(run()).toBe('dark')
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    expect(run()).toBe('dark')
  })
  it('is light where the browser has no matchMedia', () => {
    vi.stubGlobal('matchMedia', undefined)
    expect(run()).toBeNull()
  })
  it('uses the same storage key as mode.ts', async () => {
    fakeDevice(false)
    const mode = await load()
    expect(mode.THEME_KEY).toBe(KEY)
    expect(inline).toContain(`'${KEY}'`)
  })
})

describe('System follows the device (R7)', () => {
  it('sets dark on a dark device and follows it when it changes', async () => {
    const device = fakeDevice(true)
    const mode = await load()
    expect(mode.currentMode()).toBe('dark')
    device.set(false)
    expect(theme()).toBeNull()
    expect(mode.currentMode()).toBe('light')
    device.set(true)
    expect(theme()).toBe('dark')
  })
  it('Light and Dark ignore the device', async () => {
    const device = fakeDevice(false)
    const mode = await load()
    mode.setTheme('dark')
    device.set(false)
    expect(theme()).toBe('dark')
    mode.setTheme('light')
    device.set(true)
    expect(theme()).toBeNull()
  })
})

describe('choosing a theme (R7)', () => {
  it('applies at once and is stored under accountable-theme', async () => {
    fakeDevice(true)
    const mode = await load()
    mode.setTheme('light')
    expect(theme()).toBeNull()
    expect(localStorage.getItem(KEY)).toBe('light')
    mode.setTheme('dark')
    expect(theme()).toBe('dark')
    expect(localStorage.getItem(KEY)).toBe('dark')
    mode.setTheme('light')
    mode.setTheme('system')
    expect(theme()).toBe('dark')
    expect(localStorage.getItem(KEY)).toBe('system')
    expect(mode.currentChoice()).toBe('system')
  })
  it('re-renders components that use the mode or the choice', async () => {
    const device = fakeDevice(false)
    const mode = await load()
    const { result } = renderHook(() => [mode.useMode(), mode.useThemeChoice()])
    expect(result.current).toEqual(['light', 'system'])
    act(() => mode.setTheme('dark'))
    expect(result.current).toEqual(['dark', 'dark'])
    act(() => mode.setTheme('system'))
    expect(result.current).toEqual(['light', 'system'])
    act(() => device.set(true))
    expect(result.current).toEqual(['dark', 'system'])
  })
  it('still changes for the visit when storage is blocked', async () => {
    fakeDevice(false)
    const mode = await load()
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    mode.setTheme('dark')
    expect(theme()).toBe('dark')
    expect(mode.currentChoice()).toBe('dark')
  })
})
