import * as Menu from '@radix-ui/react-dropdown-menu'
import { Check, LogOut, Monitor, Moon, Sun } from 'lucide-react'
import { signOut, useMe } from '../auth/session'
import { setTheme, useThemeChoice, type ThemeChoice } from '../theme/mode'
import './UserMenu.css'

const CHOICES = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'System', icon: Monitor },
] as const

/** The first letters of the first and last words, in capitals, as the backend works them out (R87). */
function initials(name: string): string {
  const words = name.split(/\s+/).filter(Boolean)
  if (words.length === 0) return ''
  const first = words[0][0]
  return (words.length === 1 ? first : first + words[words.length - 1][0]).toUpperCase()
}

/**
 * The person's menu at the right end of the top bar (sign-in.md §5.5): a round button with their
 * initials opens their name and email, the theme choice and Sign out.
 */
export function UserMenu() {
  const me = useMe().data
  const choice = useThemeChoice()
  return (
    <Menu.Root>
      <Menu.Trigger asChild>
        <button
          type="button"
          className="user-menu-button"
          aria-label={me ? `Your account, ${me.name}` : 'Your account'}
        >
          <span aria-hidden>{me ? initials(me.name) : ''}</span>
        </button>
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content className="user-menu" align="end" sideOffset={6}>
          {me && (
            <div className="user-menu-who">
              <div className="user-menu-name">{me.name}</div>
              <div className="user-menu-email">{me.email}</div>
            </div>
          )}
          <Menu.Group className="user-menu-group">
            <Menu.Label className="user-menu-label">Theme</Menu.Label>
            <Menu.RadioGroup value={choice} onValueChange={(v) => setTheme(v as ThemeChoice)}>
              {CHOICES.map(({ value, label, icon: Icon }) => (
                <Menu.RadioItem
                  key={value}
                  value={value}
                  className="user-menu-item"
                  // Applies at once and leaves the menu open, so the change can be seen.
                  onSelect={(e) => e.preventDefault()}
                >
                  <Icon size={16} strokeWidth={1.8} aria-hidden />
                  <span>{label}</span>
                  <Menu.ItemIndicator className="user-menu-check">
                    <Check size={16} strokeWidth={2} aria-hidden />
                  </Menu.ItemIndicator>
                </Menu.RadioItem>
              ))}
            </Menu.RadioGroup>
          </Menu.Group>
          <Menu.Item className="user-menu-item" onSelect={() => void signOut()}>
            <LogOut size={16} strokeWidth={1.8} aria-hidden />
            <span>Sign out</span>
          </Menu.Item>
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  )
}
