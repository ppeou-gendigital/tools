import '@mantine/core/styles.css'
import './styles.css'

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { ThemeRoot } from './ThemeRoot.jsx'
import { Popup } from './Popup.jsx'

document.documentElement.classList.add('popup-root')

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ThemeRoot>
      {({ colorScheme, setColorScheme }) => (
        <Popup colorScheme={colorScheme} setColorScheme={setColorScheme} />
      )}
    </ThemeRoot>
  </StrictMode>,
)
