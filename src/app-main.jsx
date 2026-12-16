import '@mantine/core/styles.css'
import './styles.css'

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { ThemeRoot } from './ThemeRoot.jsx'
import { Dashboard } from './Dashboard.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ThemeRoot>
      {({ colorScheme, setColorScheme }) => (
        <Dashboard colorScheme={colorScheme} setColorScheme={setColorScheme} />
      )}
    </ThemeRoot>
  </StrictMode>,
)
