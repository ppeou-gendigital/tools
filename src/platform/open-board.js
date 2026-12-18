// One board window, reused. The toolbar action is the front door: clicking it
// raises the board if it is already open, otherwise it opens it as a popup
// window of 800×600. A board is a place you keep open beside the pages you are
// saving, so it gets its own window rather than a tab competing with them.
//
// Activating a tab does not focus its window, so a board living in another
// window is raised explicitly.

export const BOARD_SIZE = Object.freeze({ width: 800, height: 600 })

export async function openBoard(
  tabs,
  url,
  windows = globalThis.chrome?.windows,
  size = BOARD_SIZE,
) {
  const open = (await tabs.query({})) ?? []
  const existing = open.find((tab) => tab.url === url) ?? null

  if (existing) {
    await tabs.update(existing.id, { active: true })
    if (existing.windowId != null && windows?.update) {
      await windows.update(existing.windowId, { focused: true })
    }
    return { created: false, tab: existing }
  }

  // A browser without the windows API can still show the board; a tab is a
  // worse board, not a broken one.
  if (!windows?.create) {
    const tab = await tabs.create({ url, active: true })
    return { created: true, tab }
  }

  const window = await windows.create({
    url,
    type: 'popup',
    width: size.width,
    height: size.height,
    focused: true,
  })
  return { created: true, window, tab: window?.tabs?.[0] ?? null }
}
