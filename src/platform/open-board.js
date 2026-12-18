// One board tab, reused. The toolbar action is the front door: clicking it
// focuses the board if it is already open, otherwise it creates it.
//
// Activating a tab does not focus its window, so a board living in another
// window is raised explicitly when the windows API is available.

export async function openBoard(tabs, url, windows = globalThis.chrome?.windows) {
  const open = (await tabs.query({})) ?? []
  const existing = open.find((tab) => tab.url === url) ?? null

  if (existing) {
    await tabs.update(existing.id, { active: true })
    if (existing.windowId != null && windows?.update) {
      await windows.update(existing.windowId, { focused: true })
    }
    return { created: false, tab: existing }
  }

  const tab = await tabs.create({ url, active: true })
  return { created: true, tab }
}
