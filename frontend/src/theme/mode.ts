import { useSyncExternalStore } from 'react'

/**
 * Light or dark mode (spec §1, R7, R8): a display setting of this browser, kept in
 * localStorage, never sent to the backend. Light is the default; anything but a stored
 * 'dark' means light.
 *
 * The inline script in index.html repeats MODE_KEY and the 'dark' check so the mode is set
 * before the first paint. Keep the two in step.
 */
export type Mode = 'light' | 'dark'

export const MODE_KEY = 'accountable-theme'

const listeners = new Set<() => void>()

/** The mode in force: what's on <html>, where index.html's inline script put the stored one. */
export function currentMode(): Mode {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'
}

/** Switches the whole app at once, remembers the choice, and tells useMode() users. */
export function setMode(mode: Mode): void {
  if (mode === 'dark') document.documentElement.dataset.theme = 'dark'
  else delete document.documentElement.dataset.theme
  try {
    localStorage.setItem(MODE_KEY, mode)
  } catch {
    // Storage blocked: the mode still switches for this visit.
  }
  listeners.forEach((l) => l())
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useMode(): Mode {
  return useSyncExternalStore(subscribe, currentMode)
}
