import { createRoot } from 'react-dom/client'
import { App } from './App.jsx'
import './ide.css'

// Paint the OS theme before React mounts so a dark window never flashes light.
document.documentElement.dataset.theme = window.matchMedia('(prefers-color-scheme: dark)').matches
  ? 'dark'
  : 'light'

createRoot(document.getElementById('root')).render(<App />)
