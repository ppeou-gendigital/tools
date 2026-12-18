// MV3 service worker: the right-click save and the toolbar's board window.
//
// It stays deliberately small. Registering the menu at the top level means a
// reloaded extension gets its menu immediately, without waiting for an install
// event; removeAll followed by create is idempotent. The click handler is the
// same function the tests drive with a fake chrome and a real store.

import { createApi } from '../api/client.js'
import { createIndexedDbStore } from '../db/indexeddb.js'
import { registerMenus, createMenuHandler } from './context-menu.js'
import { createBadgeFeedback } from './feedback.js'
import { openBoard } from './open-board.js'

const api = createApi({ store: createIndexedDbStore() })
const onMenuClick = createMenuHandler({
  api,
  feedback: createBadgeFeedback({ action: chrome.action }),
})

registerMenus(chrome.contextMenus)

chrome.contextMenus.onClicked.addListener((info, tab) => {
  void onMenuClick(info, tab)
})

// The toolbar is the board's front door: one 800×600 window, focused rather
// than cloned.
chrome.action.onClicked.addListener(() => {
  void openBoard(chrome.tabs, chrome.runtime.getURL('board.html'), chrome.windows)
})

