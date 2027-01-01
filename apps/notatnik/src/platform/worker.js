// The toolbar button is the extension's front door: focus the notatnik tab when
// one exists, otherwise open it. chrome.runtime.getContexts avoids asking for
// the `tabs` permission just to look for our own page.

const IDE_PAGE = 'ide.html'
const CAPTURE_KEY = 'pendingCompareCaptures'

async function openIde() {
  const url = chrome.runtime.getURL(IDE_PAGE)

  try {
    const contexts = await chrome.runtime.getContexts({
      contextTypes: ['TAB'],
      documentUrls: [url],
    })
    const context = contexts.find((entry) => typeof entry.tabId === 'number' && entry.tabId >= 0)
    if (context) {
      await chrome.tabs.update(context.tabId, { active: true })
      if (typeof context.windowId === 'number' && context.windowId >= 0) {
        await chrome.windows.update(context.windowId, { focused: true })
      }
      return
    }
  } catch (error) {
    console.warn('notatnik: could not find an open tab', error)
  }

  await chrome.tabs.create({ url })
}

function capturePage() {
  return {
    text: document.documentElement.outerHTML,
    title: document.title,
    url: location.href,
    contentType: 'text/html',
  }
}

async function queueCapture(info, tab) {
  if (info.menuItemId !== 'notatnik-compare-page' || !tab?.id) return
  try {
    const [entry] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: capturePage,
    })
    const result = entry?.result
    if (!result?.text) return
    const capture = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      tabId: tab.id,
      tabExtract: 'dom',
      title: result.title || tab.title || result.url,
      url: result.url || tab.url,
      text: result.text,
      contentType: result.contentType,
      fetchedAt: Date.now(),
    }
    const stored = await chrome.storage.session.get(CAPTURE_KEY)
    const captures = Array.isArray(stored?.[CAPTURE_KEY]) ? stored[CAPTURE_KEY] : []
    await chrome.storage.session.set({ [CAPTURE_KEY]: [...captures.slice(-4), capture] })
    await openIde()
    chrome.runtime.sendMessage({ type: 'notatnik:compare-capture' }).catch(() => {})
  } catch (error) {
    console.warn('notatnik: could not capture the page', error)
  }
}

chrome.action.onClicked.addListener(() => {
  void openIde()
})

chrome.commands.onCommand.addListener((command) => {
  if (command === 'open-notatnik') void openIde()
})

function ensureContextMenu() {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: 'notatnik-compare-page',
      title: 'Send page to notatnik compare',
      contexts: ['page'],
    })
  })
}

chrome.runtime.onInstalled.addListener(() => ensureContextMenu())
chrome.runtime.onStartup.addListener(() => ensureContextMenu())
chrome.contextMenus.onClicked.addListener((info, tab) => {
  void queueCapture(info, tab)
})

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type !== 'notatnik:devtools-compare' || !Array.isArray(message.sources)) {
    return false
  }
  void (async () => {
    try {
      await chrome.storage.session.set({ pendingDevtoolsCompare: message.sources.slice(0, 4) })
      await openIde()
      sendResponse?.({ ok: true })
    } catch (error) {
      sendResponse?.({ ok: false, error: error.message })
    }
  })()
  return true
})

ensureContextMenu()
