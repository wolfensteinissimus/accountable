import { afterEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { act, renderHook } from '@testing-library/react'
import { currentMode, MODE_KEY, setMode, useMode } from './mode'

// The inline script from index.html, which applies the stored mode before the first paint.
const html = readFileSync(resolve(__dirname, '../../index.html'), 'utf8')
const inline = html.match(/<script>([\s\S]*?)<\/script>/)![1]

/** Runs the inline script as a page load would, and returns the mode it put on <html>. */
function load(): string {
  new Function(inline)()
  return currentMode()
}

afterEach(() => {
  localStorage.clear()
  delete document.documentElement.dataset.theme
  vi.restoreAllMocks()
})

describe('the stored mode, applied by index.html before the first paint (R8)', () => {
  it('is light when nothing is stored', () => {
    expect(load()).toBe('light')
  })
  it('is dark when dark is stored, and light when light is', () => {
    localStorage.setItem(MODE_KEY, 'dark')
    expect(load()).toBe('dark')
    delete document.documentElement.dataset.theme
    localStorage.setItem(MODE_KEY, 'light')
    expect(load()).toBe('light')
  })
  it('is light for a value it does not recognise', () => {
    localStorage.setItem(MODE_KEY, 'purple')
    expect(load()).toBe('light')
  })
  it('is light when storage cannot be read', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    expect(load()).toBe('light')
  })
  it('uses the same storage key as mode.ts', () => {
    expect(inline).toContain(`'${MODE_KEY}'`)
  })
})

describe('switching mode (R7)', () => {
  it('sets data-theme on <html> and remembers the choice', () => {
    setMode('dark')
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(localStorage.getItem(MODE_KEY)).toBe('dark')
    expect(currentMode()).toBe('dark')
    setMode('light')
    expect(document.documentElement.dataset.theme).toBeUndefined()
    expect(localStorage.getItem(MODE_KEY)).toBe('light')
    expect(currentMode()).toBe('light')
  })
  it('re-renders components that use the mode', () => {
    const { result } = renderHook(() => useMode())
    expect(result.current).toBe('light')
    act(() => setMode('dark'))
    expect(result.current).toBe('dark')
    act(() => setMode('light'))
    expect(result.current).toBe('light')
  })
  it('still switches for the visit when storage is blocked', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    setMode('dark')
    expect(currentMode()).toBe('dark')
  })
})
