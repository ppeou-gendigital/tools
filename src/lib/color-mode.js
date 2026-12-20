// Shared day/night resolution for the popup and the DevTools panel.

export const SUNRISE_HOUR = 6
export const SUNSET_HOUR = 18

export function isDaytime(date) {
  const hour = date.getHours()
  return hour >= SUNRISE_HOUR && hour < SUNSET_HOUR
}

export function resolveColorScheme(colorScheme, systemDark, now) {
  if (colorScheme === 'light') return 'light'
  if (colorScheme === 'dark') return 'dark'
  if (colorScheme === 'sunrise') return isDaytime(now) ? 'light' : 'dark'
  return systemDark ? 'dark' : 'light'
}
