// The theme is a four-way choice, not a switch: light, dark, the system's own
// preference, or the sun itself. "System" is the default and keeps following
// the OS after you have visited it, so the choice can always be made again.
// "Sunrise / sunset" is for an OS that never changes on its own: see solar.js,
// which works from the timezone and asks for nothing.

import { isDaylight } from './solar.js'

export const THEMES = Object.freeze(['system', 'light', 'dark', 'sun'])

const LABELS = { system: 'System', light: 'Light', dark: 'Dark', sun: 'Sunrise / sunset' }
const ICONS = { system: 'monitor', light: 'sun', dark: 'moon', sun: 'sunrise' }

export const isTheme = (value) => THEMES.includes(value)

export const themeLabel = (choice) => LABELS[choice] ?? LABELS.system

export const themeIcon = (choice) => ICONS[choice] ?? ICONS.system

// The theme to put on the page: a preference wins, "system" asks the OS, "sun"
// asks the sky. An unknown value is treated as "system" rather than as a broken
// page.
export function resolveTheme(choice, prefersDark, { now = new Date(), timeZone } = {}) {
  const theme = isTheme(choice) ? choice : 'system'
  if (theme === 'sun') return isDaylight({ now, timeZone }) ? 'light' : 'dark'
  if (theme !== 'system') return theme
  return prefersDark ? 'dark' : 'light'
}
