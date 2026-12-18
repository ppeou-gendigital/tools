// One board tab, reused. The toolbar action is the front door: clicking it
// focuses the board if it is already open, otherwise it creates it.

export async function openBoard(tabs, url) {
  const open = (await tabs.query({})) ?? []
  const existing = open.find((tab) => tab.url === url) ?? null

  if (existing) {
    await tabs.update(existing.id, { active: true })
    return { created: false, tab: existing }
  }

  const tab = await tabs.create({ url, active: true })
  return { created: true, tab }
}
