import { ext } from './webext.js'

export function extensionAvailable() {
  return Boolean(ext?.runtime?.id)
}

export function openDashboard(tab) {
  if (extensionAvailable() && ext.runtime?.openOptionsPage) {
    if (tab) ext.storage?.local?.set({ 'ops.openTab': tab })
    ext.runtime.openOptionsPage()
    return
  }
  window.open(tab ? `/app.html?tab=${tab}` : '/app.html', '_blank')
}

// The tab behind the action popup. `tabs.query` needs no permission for an id;
// url/title would, and the tester only needs the id. The AEM lane reads the
// same tab with activeTab, which the toolbar click grants for this one tab.
export async function activeTabInfo() {
  if (!extensionAvailable() || !ext.tabs?.query) {
    return { id: null, url: null }
  }
  try {
    const tabs = await ext.tabs.query({ active: true, currentWindow: true })
    const tab = tabs?.[0]
    return { id: tab?.id ?? null, url: tab?.url ?? null }
  } catch {
    return { id: null, url: null }
  }
}

export function openExternal(url) {
  if (extensionAvailable() && ext.tabs?.create) {
    ext.tabs.create({ url })
    return
  }
  window.open(url, '_blank', 'noopener')
}
