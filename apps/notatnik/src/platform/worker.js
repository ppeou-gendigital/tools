// The toolbar button is the extension's front door: focus the notatnik tab when
// one exists, otherwise open it. chrome.runtime.getContexts avoids asking for
// the `tabs` permission just to look for our own page.

const IDE_PAGE = 'ide.html'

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

chrome.action.onClicked.addListener(() => {
  void openIde()
})

chrome.commands.onCommand.addListener((command) => {
  if (command === 'open-notatnik') void openIde()
})
