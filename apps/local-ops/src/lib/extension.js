export function extensionAvailable() {
  return typeof chrome !== 'undefined' && Boolean(chrome.runtime?.id)
}

export function openDashboard(tab) {
  if (extensionAvailable() && chrome.runtime?.openOptionsPage) {
    if (tab) chrome.storage?.local?.set({ 'ops.openTab': tab })
    chrome.runtime.openOptionsPage()
    return
  }
  window.open(tab ? `/app.html?tab=${tab}` : '/app.html', '_blank')
}

export function openExternal(url) {
  if (extensionAvailable() && chrome.tabs?.create) {
    chrome.tabs.create({ url })
    return
  }
  window.open(url, '_blank', 'noopener')
}
