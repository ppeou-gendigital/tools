// Turns a context-menu click into what the bookmark store needs: a URL and a
// title. Kept separate from the menu plumbing so a later "add this tab" control
// can reuse the page half without knowing about menus.

export function pageTarget(info, tab) {
  const url = info.pageUrl ?? tab?.url ?? null
  if (!url) return null
  return { url, title: tab?.title ?? '' }
}

export function linkTarget(info) {
  if (!info.linkUrl) return null
  // Chrome sends the selected text only when the user selected some. Without it
  // there is no title to invent, and the store accepts an empty one.
  return { url: info.linkUrl, title: info.selectionText?.trim() ?? '' }
}

export function targetFor(menuItemId, info, tab) {
  if (menuItemId === 'favoritos.save-page') return pageTarget(info, tab)
  if (menuItemId === 'favoritos.save-link') return linkTarget(info)
  return null
}
