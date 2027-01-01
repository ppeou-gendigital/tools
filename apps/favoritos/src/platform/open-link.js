// Opening a saved link: a new tab in the extension, a window on the dev server.
// Keeping it a function of tabs makes the click handler testable without chrome.

export async function openLink(tabs, url, fallback = globalThis.open) {
  if (tabs?.create) {
    await tabs.create({ url, active: true })
    return { opened: 'tab' }
  }

  fallback?.(url, '_blank', 'noopener')
  return { opened: 'window' }
}
