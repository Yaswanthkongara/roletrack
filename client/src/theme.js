const storageKey = 'roletrack.theme'
const subscribers = new Set()
let theme = 'light'
let preference = null
let systemTheme

function parsePreference(value) {
  return value === 'light' || value === 'dark' ? value : null
}

function getPreferredTheme() {
  return preference ?? (systemTheme?.matches ? 'dark' : 'light')
}

function applyTheme(nextTheme) {
  document.documentElement.dataset.theme = nextTheme
  if (nextTheme === theme) return

  theme = nextTheme
  for (const notify of subscribers) notify()
}

export function initializeTheme() {
  if (systemTheme) return

  systemTheme = window.matchMedia('(prefers-color-scheme: dark)')
  try {
    preference = parsePreference(window.localStorage.getItem(storageKey))
  } catch {
    // Keep the theme usable when browser storage is unavailable.
  }

  applyTheme(getPreferredTheme())
  systemTheme.addEventListener('change', () => applyTheme(getPreferredTheme()))
  window.addEventListener('storage', ({ key, newValue }) => {
    if (key !== storageKey && key !== null) return
    preference = parsePreference(newValue)
    applyTheme(getPreferredTheme())
  })
}

export function getTheme() {
  return theme
}

export function subscribeTheme(notify) {
  subscribers.add(notify)
  return () => subscribers.delete(notify)
}

export function toggleTheme() {
  preference = theme === 'dark' ? 'light' : 'dark'
  applyTheme(preference)
  try {
    window.localStorage.setItem(storageKey, preference)
  } catch {
    // The current page still reflects the chosen theme.
  }
}
