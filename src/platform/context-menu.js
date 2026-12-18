// The right-click menu: one parent entry, one item for the page and one for a
// link. Registration is Chrome's business; deciding what to save is not.

import { targetFor } from './current-page.js'

export const MENU = Object.freeze({
  parent: 'favoritos',
  page: 'favoritos.save-page',
  link: 'favoritos.save-link',
})

export function registerMenus(menus) {
  menus.removeAll(() => {
    menus.create({ id: MENU.parent, title: 'Favoritos', contexts: ['page', 'link'] })
    menus.create({
      id: MENU.page,
      parentId: MENU.parent,
      title: 'Add page to Favoritos',
      contexts: ['page'],
    })
    menus.create({
      id: MENU.link,
      parentId: MENU.parent,
      title: 'Add link to Favoritos',
      contexts: ['link'],
    })
  })
}

// Returns a handler that never rejects: a failed save must not leave an
// unhandled rejection in a service worker, it must show up on the badge.
export function createMenuHandler({ api, feedback }) {
  return async function onMenuClick(info, tab) {
    const target = targetFor(info.menuItemId, info, tab)
    if (!target) return { ignored: true }

    try {
      const result = await api.bookmarks.save(target)
      await feedback.saved(result)
      return result
    } catch (error) {
      await feedback.failed(error)
      return { error }
    }
  }
}
