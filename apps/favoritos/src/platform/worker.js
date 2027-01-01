// MV3 service worker: the right-click save. The toolbar opens the board as a
// regular action popup, which the manifest declares, so there is no click
// handler here to keep in step with it.
//
// It stays deliberately small. Registering the menu at the top level means a
// reloaded extension gets its menu immediately, without waiting for an install
// event; removeAll followed by create is idempotent. The click handler is the
// same function the tests drive with a fake chrome and a real store.

import { createApi } from '../api/client.js'
import { createIndexedDbStore } from '../db/indexeddb.js'
import { registerMenus, createMenuHandler } from './context-menu.js'
import { createBadgeFeedback } from './feedback.js'
import { registerOmnibox } from './omnibox.js'

const api = createApi({ store: createIndexedDbStore() })
const onMenuClick = createMenuHandler({
  api,
  feedback: createBadgeFeedback({ action: chrome.action }),
})

registerMenus(chrome.contextMenus)

chrome.contextMenus.onClicked.addListener((info, tab) => {
  void onMenuClick(info, tab)
})

// The address bar's `fj` reads the same jump prefs as the bar in the page.
// Chrome only offers the keyword where the omnibox API exists (not the dev
// server), so the guard is about the test harness, not a permission.
if (chrome.omnibox) {
  registerOmnibox(chrome.omnibox, { storage: chrome.storage, tabs: chrome.tabs })
}

