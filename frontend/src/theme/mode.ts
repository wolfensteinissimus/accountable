import { useSyncExternalStore } from 'react'

/**
 * The theme (spec §1, R7, R8): a display setting of this browser, kept in localStorage, never
 * sent to the backend. The choice is Light, Dark or System; System, the default, follows the
 * device's setting and its changes while the app is open. A missing or unrecognised stored value
 * means System; a `light` or `dark` saved before System existed is kept.
 *
 * The inline script in index.html repeats THEME_KEY, the stored values and the device check so
 * the mode is set before the first paint. Keep the two in step.
 */
export type ThemeChoice = 'light' | 'dark' | 'system'

/** The mode in force, worked out from the choice and, for System, the device. */
export type Mode = 'light' | 'dark'

export const THEME_KEY = 'accountable-theme'

const DEVICE_DARK = '(prefers-color-scheme: dark)'

const listeners = new Set<() => void>()

function readChoice(): ThemeChoice {
  try {
    const stored = localStorage.getItem(THEME_KEY)
    return stored === 'light' || stored === 'dark' ? stored : 'system'
  } catch {
    return 'system'
  }
}

/** The device's query, or null where the browser (or jsdom) has no matchMedia. */
function deviceQuery(): MediaQueryList | null {
  return typeof window.matchMedia === 'function' ? window.matchMedia(DEVICE_DARK) : null
}

// Held here as well as in storage, so a choice still holds for the visit when storage is blocked.
let choice: ThemeChoice = readChoice()

/** Puts the mode in force on <html> and tells useMode() and useThemeChoice() users. */
function apply(): void {
  const dark = choice === 'dark' || (choice === 'system' && deviceQuery()?.matches === true)
  if (dark) document.documentElement.dataset.theme = 'dark'
  else delete document.documentElement.dataset.theme
  listeners.forEach((l) => l())
}

// Follow the device while the app is open; only System listens to it.
deviceQuery()?.addEventListener('change', () => {
  if (choice === 'system') apply()
})
apply()

/** The mode in force: what's on <html>. */
export function currentMode(): Mode {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'
}

/** The theme chosen: Light, Dark or System. */
export function currentChoice(): ThemeChoice {
  return choice
}

/** Applies a choice to the whole app at once and remembers it in this browser. */
export function setTheme(next: ThemeChoice): void {
  choice = next
  try {
    localStorage.setItem(THEME_KEY, next)
  } catch {
    // Storage blocked: the theme still changes for this visit.
  }
  apply()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** The mode in force; components that draw with it (the charts) redraw when it changes. */
export function useMode(): Mode {
  return useSyncExternalStore(subscribe, currentMode)
}

/** The theme chosen, for the user menu's check mark. */
export function useThemeChoice(): ThemeChoice {
  return useSyncExternalStore(subscribe, currentChoice)
}
