import { Moon, Sun } from 'lucide-react'
import { setMode, useMode } from '../theme/mode'

/** The light/dark switch at the foot of the rail (§5.3). It names the mode it switches to. */
export function ModeToggle() {
  const dark = useMode() === 'dark'
  const Icon = dark ? Sun : Moon
  return (
    <button
      type="button"
      className="rail-link mode-toggle"
      aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      onClick={() => setMode(dark ? 'light' : 'dark')}
    >
      <Icon size={22} strokeWidth={1.8} aria-hidden />
      <span>{dark ? 'Light' : 'Dark'}</span>
    </button>
  )
}
