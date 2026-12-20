import '@mantine/core/styles.css'
import './styles.css'
import './media.css'

import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { MantineProvider } from '@mantine/core'
import App from './App.jsx'
import { theme } from './theme.js'
import { useChromeStorage } from './hooks/useChromeStorage.js'
import { useSystemDark } from './hooks/useSystemDark.js'
import { resolveColorScheme } from './lib/color-mode.js'

function Root() {
  const [colorScheme, setColorScheme] = useChromeStorage(
    'aemJump.colorScheme',
    'system',
  )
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
      <App colorScheme={colorScheme} onColorSchemeChange={setColorScheme} />
    </MantineProvider>
  )
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Root />
  </StrictMode>,
)
