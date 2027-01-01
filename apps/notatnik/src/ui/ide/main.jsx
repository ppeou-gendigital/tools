import { createRoot } from 'react-dom/client'
import { App } from './App.jsx'
import './ide.css'

// Paint the last resolved theme before React mounts so a reload never flashes
// the other one. The live resolver in useIde replaces this immediately.
const cachedTheme = (() => {
  try {
    return window.localStorage.getItem('notatnik:theme')
  } catch {
    return null
  }
})()
document.documentElement.dataset.theme =
  cachedTheme === 'dark' || cachedTheme === 'light'
    ? cachedTheme
    : window.matchMedia('(prefers-color-scheme: dark)').matches
      ? 'dark'
      : 'light'

createRoot(document.getElementById('root')).render(<App />)
