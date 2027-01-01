// Theme preference resolution. `system` follows prefers-color-scheme,
// `sunrise` follows the sun at the configured location, and the explicit values
// win over both.

import { themeForSun } from './sun.js'

export const THEMES = ['system', 'light', 'dark', 'sunrise']

// Order used by the title-bar button and the command palette.
export function nextTheme(pref) {
  const index = THEMES.indexOf(pref)
  return THEMES[(index + 1) % THEMES.length]
}

export function hasLocation(location) {
  return (
    Boolean(location) &&
    Number.isFinite(location.lat) &&
    Number.isFinite(location.lon) &&
    location.lat >= -90 &&
    location.lat <= 90 &&
    location.lon >= -180 &&
    location.lon <= 180
  )
}

export function resolveTheme({ pref, systemDark, now = new Date(), location = null } = {}) {
  const system = systemDark ? 'dark' : 'light'
  if (pref === 'light' || pref === 'dark') return pref
  if (pref === 'sunrise') {
    if (!hasLocation(location)) return system
    return themeForSun({ now, lat: location.lat, lon: location.lon, fallback: system })
  }
  return system
}

export function describeTheme({ pref, systemDark, now = new Date(), location = null } = {}) {
  if (pref === 'sunrise' && hasLocation(location)) {
    const resolved = resolveTheme({ pref, systemDark, now, location })
    return resolved === 'light' ? 'Light until sunset' : 'Dark until sunrise'
  }
  return pref === 'system' ? 'Follows the system' : pref === 'sunrise' ? 'Set a location' : ''
}
