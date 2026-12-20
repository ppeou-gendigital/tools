import '@mantine/core/styles.css'
import '../media.css'
import './panel.css'

import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { MantineProvider } from '@mantine/core'
import { MediaPanel } from '../components/MediaPanel.jsx'
import { theme } from '../theme.js'
import { useChromeStorage } from '../hooks/useChromeStorage.js'
import { useSystemDark } from '../hooks/useSystemDark.js'
import { resolveColorScheme } from '../lib/color-mode.js'

function Root() {
  const [colorScheme] = useChromeStorage('aemJump.colorScheme', 'system')
  const systemDark = useSystemDark()
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    if (colorScheme !== 'sunrise') return undefined
    const timer = window.setInterval(() => setNow(new Date()), 60_000)
    return () => window.clearInterval(timer)
  }, [colorScheme])

  return (
    <MantineProvider
      theme={theme}
      forceColorScheme={resolveColorScheme(colorScheme, systemDark, now)}
    >
      <MediaPanel />
    </MantineProvider>
  )
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Root />
  </StrictMode>,
)
