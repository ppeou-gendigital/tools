import { buildAemLinkGroups } from './aem/registry.js'

// The AEM Jump popup groups, in the order the reader sees there. The board
// folds them for display (see AEM_LANE_GROUPS), but the registry keeps its five
// groups so a link keeps its rule and neighbours when it moves between popups.
export const AEM_GROUP_ORDER = ['page', 'developer', 'manage', 'consoles', 'components']

// AEM Jump prints five heads; the board's xs lane cannot hold them in one
// column (five heads plus four group gaps want ~518px of a 378px budget), so
// the board folds the three system groups into one Consoles head. This is
// presentation only: the ported registry and AEM Jump keep all five groups, and
// every link keeps its rule id and `aem:<id>` ref.
export const AEM_LANE_GROUPS = [
  { id: 'page', name: 'Page', from: ['page'] },
  { id: 'developer', name: 'Developer tools', from: ['developer'] },
  { id: 'consoles', name: 'Consoles', from: ['manage', 'consoles', 'components'] },
]

// A URL in, a board lane out. Every rule is emitted, including the ones the
// current URL cannot satisfy: a dimmed tile keeps the group's shape stable, the
// same reason AEM Jump keeps its groups. The lane is never conditional on the
// tab being AEM: a normal page still shows the three board heads, with only the
// page-agnostic actions enabled, and a URL Chrome withholds shows them all
// dimmed. Groups that vanish are worse than groups that explain themselves.
export function aemLane(input, { now = Date.now() } = {}) {
  if (input == null) return null

  const raw = String(input).trim()
  let usable = false
  try {
    const { protocol } = new URL(raw)
    usable = protocol === 'http:' || protocol === 'https:'
  } catch {
    usable = false
  }

  // The registry is only ever asked about a URL it can parse. When the tab's
  // own URL is withheld or unparseable, the placeholder gives the same five
  // registry groups with every destination dimmed, so the lane keeps its place
  // on the board instead of vanishing with the tab.
  let built = null
  if (usable) {
    try {
      built = buildAemLinkGroups(raw, { now })
    } catch {
      usable = false
    }
  }
  if (!built) {
    try {
      built = buildAemLinkGroups('https://unavailable.invalid/', { now })
    } catch {
      return null
    }
  }

  const byId = new Map(built.groups.map((group) => [group.id, group]))
  const counts = new Map()
  const links = new Map()
  const items = []

  for (const laneGroup of AEM_LANE_GROUPS) {
    const groupLinks = []

    for (const id of laneGroup.from) {
      const group = byId.get(id)
      if (!group) continue

      // A tab whose URL is unreadable (chrome://, the new tab page) keeps the
      // same heads but no destination can apply to it.
      if (usable) groupLinks.push(...group.links)
      else {
        groupLinks.push(
          ...group.links.map((link) => ({
            ...link,
            href: null,
            disabledReason: 'Not an AEM page',
          })),
        )
      }
    }

    const tiles = groupLinks.map((link) => {
      const ref = `aem:${link.id}`
      links.set(ref, link)
      return { ref, kind: 'aem', id: link.id, size: 'xs' }
    })
    if (!tiles.length) continue

    const boardId = `aem-${laneGroup.id}`
    counts.set(boardId, {
      available: groupLinks.filter((link) => link.href).length,
      total: groupLinks.length,
    })
    items.push({ kind: 'group', id: boardId, name: laneGroup.name, tiles })
  }

  if (!items.length) return null

  return {
    lane: { id: 'aem', name: null, items },
    counts,
    links,
    context: built.parsed,
  }
}
