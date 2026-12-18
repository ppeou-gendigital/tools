// The theme is a three-way choice, not a switch: light, dark, or the system's
// own preference. "System" is the default and keeps following the OS after you
// have visited it, so the choice can always be made again.

export const THEMES = Object.freeze(['system', 'light', 'dark'])

const LABELS = { system: 'System', light: 'Light', dark: 'Dark' }
const ICONS = { system: 'monitor', light: 'sun', dark: 'moon' }

export const isTheme = (value) => THEMES.includes(value)

export const themeLabel = (choice) => LABELS[choice] ?? LABELS.system

export const themeIcon = (choice) => ICONS[choice] ?? ICONS.system

// The theme to put on the page: a preference wins, "system" asks the OS. An
// unknown value is treated as "system" rather than as a broken page.
export function resolveTheme(choice, prefersDark) {
  const theme = isTheme(choice) ? choice : 'system'
  if (theme !== 'system') return theme
  return prefersDark ? 'dark' : 'light'
}
