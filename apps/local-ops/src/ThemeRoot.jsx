import { useEffect, useState } from 'react'
import { MantineProvider } from '@mantine/core'
import { theme } from './theme.js'
import { useChromeStorage } from './hooks/useChromeStorage.js'
import { THEME_KEY } from './lib/connection.js'

const SUNRISE_HOUR = 6
const SUNSET_HOUR = 18

function isDaytime(date) {
  const hour = date.getHours()
  return hour >= SUNRISE_HOUR && hour < SUNSET_HOUR
}

function resolveColorScheme(colorScheme, systemDark, now) {
  if (colorScheme === 'light') return 'light'
  if (colorScheme === 'dark') return 'dark'
  if (colorScheme === 'sunrise') return isDaytime(now) ? 'light' : 'dark'
  return systemDark ? 'dark' : 'light'
}

function useSystemDark() {
  const [dark, setDark] = useState(
    () => window.matchMedia?.('(prefers-color-scheme: dark)')?.matches ?? false,
  )

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = (event) => setDark(event.matches)
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [])

  return dark
}

export function ThemeRoot({ children }) {
  const [colorScheme, setColorScheme] = useChromeStorage(THEME_KEY, 'system')
  const [now, setNow] = useState(() => new Date())
  const systemDark = useSystemDark()

  useEffect(() => {
    if (colorScheme !== 'sunrise') return undefined
    const update = () => setNow(new Date())
    update()
    const timer = window.setInterval(update, 60_000)
    return () => window.clearInterval(timer)
  }, [colorScheme])

  const resolved = resolveColorScheme(colorScheme, systemDark, now)

  return (
    <MantineProvider theme={theme} forceColorScheme={resolved}>
      {children({ colorScheme, setColorScheme })}
    </MantineProvider>
  )
}
