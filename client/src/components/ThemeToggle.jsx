import { useSyncExternalStore } from 'react'
import { Moon, Sun } from 'lucide-react'
import { getTheme, subscribeTheme, toggleTheme } from '../theme.js'

export function ThemeToggle({ className = '' }) {
  const dark = useSyncExternalStore(subscribeTheme, getTheme) === 'dark'
  const Icon = dark ? Sun : Moon

  return (
    <button
      type="button"
      className={`theme-toggle ${className}`.trim()}
      aria-label="Dark mode"
      aria-pressed={dark}
      title={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      onClick={toggleTheme}
    >
      <Icon size={18} aria-hidden="true" />
    </button>
  )
}
