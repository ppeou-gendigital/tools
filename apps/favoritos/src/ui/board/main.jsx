// The board page's boot. One composition root, same as the worker's: the store
// is chosen once, the API is built over it, and nothing else touches storage.
//
// On the dev server there is no chrome.runtime, so the page opens against a
// memory store with a seed; the seed branch is compiled out of the extension.

import { createRoot } from 'react-dom/client'
import { createApi } from '../../api/client.js'
import { createIndexedDbStore } from '../../db/indexeddb.js'
import { createPrefs } from '../../platform/prefs.js'
import { openLink } from '../../platform/open-link.js'
import { App } from './App.jsx'
import './board.css'

const DEV = import.meta.env.DEV && !globalThis.chrome?.runtime?.id

// The action popup is a fixed surface: Chrome sizes the panel to its content,
// so the page asks for the largest popup Chrome allows. A tab, the dev server
// and the board window all fill their window instead.
if (new URLSearchParams(location.search).has('popup')) {
  document.documentElement.dataset.surface = 'popup'
}

// The themes hang off data-theme; take the OS guess before React mounts so a
// dark window never flashes light. App replaces this with the stored choice.
document.documentElement.dataset.theme = window.matchMedia('(prefers-color-scheme: dark)').matches
  ? 'dark'
  : 'light'

async function createStore() {
  if (!DEV) return createIndexedDbStore()
  const { createMemoryStore } = await import('../../db/memory.js')
  return createMemoryStore()
}

async function boot() {
  const api = createApi({ store: await createStore() })

  if (DEV) {
    // ?empty is the other half of the dev state: the board with no links at all.
    const empty = new URLSearchParams(location.search).has('empty')
    if (!empty) {
      const { seed } = await import('./seed.js')
      await seed(api)
    }
  }

  createRoot(document.getElementById('root')).render(
    <App
      api={api}
      prefs={createPrefs()}
      launch={(url) => openLink(globalThis.chrome?.tabs, url)}
    />,
  )
}

void boot()
