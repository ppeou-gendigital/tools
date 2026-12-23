// The tab behind the popup: the page the user was reading when they opened
// Favoritos. Chrome gives an extension page the active tab of the window it was
// opened from — the URL is there because the manifest asks for `tabs`.
//
// Kept out of the React tree so the "save this tab" control can ask a fake
// chrome in a test instead of a real window.

export function savableUrl(url) {
  return typeof url === 'string' && /^https?:\/\//i.test(url)
}

export async function activeTab(chromeApi = globalThis.chrome) {
  const tabs = chromeApi?.tabs
  if (typeof tabs?.query !== 'function') return null

  try {
    const result = await tabs.query({ active: true, lastFocusedWindow: true })
    const tab = Array.isArray(result) ? result[0] : null
    if (!tab?.url) return null
    return {
      url: tab.url,
      title: String(tab.title ?? ''),
      icon: String(tab.favIconUrl ?? ''),
      id: tab.id ?? null,
    }
  } catch {
    // A popup opened on a window Chrome will not describe is not an error the
    // page can do anything about; it simply has no tab to offer.
    return null
  }
}
