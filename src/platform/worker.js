// MV3 service worker: the only place where chrome.* and the model meet.
//
// It stays deliberately small. Registering the menu at the top level means a
// reloaded extension gets its menu immediately, without waiting for an install
// event; removeAll followed by create is idempotent. The click handler is the
// same function the tests drive with a fake chrome and a real store.

import { createApi } from '../api/client.js'
import { createIndexedDbStore } from '../db/indexeddb.js'
import { registerMenus, createMenuHandler } from './context-menu.js'
import { createBadgeFeedback } from './feedback.js'

const api = createApi({ store: createIndexedDbStore() })
const onMenuClick = createMenuHandler({
  api,
  feedback: createBadgeFeedback({ action: chrome.action }),
})

registerMenus(chrome.contextMenus)

chrome.contextMenus.onClicked.addListener((info, tab) => {
  void onMenuClick(info, tab)
})
