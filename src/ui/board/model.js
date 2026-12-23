// What the board shows, derived from the store records. No DOM and no API
// calls: the page reads once and this turns the records into lanes, groups and
// tag marks.
//
// A lane is a layout column, a group is a tag type, a tile is a tag, and a
// bookmark is a row inside the tag's table. A type with four groups can share
// two lanes; the order is always the one Settings shows — types by
// `sort_order`, then tags by their own `sort_order` inside the type.
//
// A bookmark with three tags appears under three tiles: that is the point of
// tags over folders. Anything no visible tile holds — untagged, archived-only,
// or pointing at a key that no longer resolves — lands in the untagged group.
// Its kind stays `inbox` because that is an internal id; the visible word is
// "Untagged", which is what the group actually holds.

import { tierFor } from './engine.js'

const MAX_REDIRECTS = 3

const fullKeyOf = (tag) => `${tag.type_key}:${tag.label}`

function collator() {
  return new Intl.Collator('en', { sensitivity: 'base', numeric: true })
}

function monogramOf(name) {
  const word = (String(name ?? '').match(/[A-Za-z0-9]+/)?.[0] ?? '?').slice(0, 2)
  return word.charAt(0).toUpperCase() + word.slice(1)
}

const linkWord = (count) => `${count} ${count === 1 ? 'link' : 'links'}`
const tagWord = (count) => `${count} ${count === 1 ? 'tag' : 'tags'}`

// Follows merge redirects the way the document contract says readers do: at
// most three hops, then give up and treat the key as unresolvable.
function resolveTag(byKey, key) {
  let tag = byKey.get(key) ?? null
  for (let hop = 0; tag && tag.merged_into && hop < MAX_REDIRECTS; hop++) {
    tag = byKey.get(tag.merged_into) ?? null
  }
  return tag
}

const isVisible = (tag) => !tag.deleted_at && !tag.is_archived && !tag.merged_into

function tagTile(tag, held, type) {
  const label = tag.label.replace(/-/g, ' ')
  const count = held.length
  return {
    ref: tag.id,
    kind: 'tag',
    key: fullKeyOf(tag),
    typeKey: tag.type_key,
    typeName: type.name,
    label,
    name: label,
    monogram: monogramOf(label),
    count,
    size: 'xs',
    aria: `${type.name} · ${label} · ${linkWord(count)} · opens the link list`,
    bookmarkIds: held.map((bookmark) => bookmark.id),
  }
}

function inboxTile(bookmarks) {
  const count = bookmarks.length
  return {
    ref: 'inbox:untagged',
    kind: 'inbox',
    key: null,
    typeKey: null,
    typeName: 'Untagged',
    label: 'untagged',
    name: 'untagged',
    glyph: 'inbox',
    count,
    size: 'xs',
    aria: `Untagged · ${linkWord(count)} · opens the link list`,
    bookmarkIds: bookmarks.map((bookmark) => bookmark.id),
  }
}

function typeGroup(type, rows) {
  const tiles = rows.map(({ tag, held }) => tagTile(tag, held, type))
  const links = new Set()
  for (const row of rows) for (const bookmark of row.held) links.add(bookmark.id)
  return {
    id: `type:${type.key}`,
    kind: 'type',
    key: type.key,
    typeKey: type.key,
    name: type.name,
    icon: type.icon || null,
    aside: `${tagWord(tiles.length)} · ${linkWord(links.size)}`,
    tiles,
  }
}

function inboxGroup(bookmarks) {
  return {
    id: 'inbox',
    kind: 'inbox',
    key: null,
    typeKey: null,
    name: 'Untagged',
    aside: linkWord(bookmarks.length),
    tiles: [inboxTile(bookmarks)],
  }
}

export function groupsFrom({ types = [], tags = [], bookmarks = [] } = {}) {
  const compare = collator()
  const liveBookmarks = bookmarks.filter((bookmark) => !bookmark.deleted_at)
  const byKey = new Map()
  for (const tag of tags) {
    if (!tag.deleted_at) byKey.set(fullKeyOf(tag), tag)
  }

  const liveTypes = types.filter((type) => !type.deleted_at)
  const typeKeys = new Set(liveTypes.map((type) => type.key))
  const visible = tags
    .filter((tag) => isVisible(tag) && typeKeys.has(tag.type_key))
    .sort(
      (a, b) =>
        compare.compare(a.type_key, b.type_key) ||
        (a.sort_order ?? 0) - (b.sort_order ?? 0) ||
        compare.compare(fullKeyOf(a), fullKeyOf(b)),
    )
  const placed = new Map(visible.map((tag) => [fullKeyOf(tag), []]))
  const held = new Set()

  for (const bookmark of liveBookmarks) {
    const targets = new Set()
    for (const key of bookmark.tag_keys ?? []) {
      const tag = resolveTag(byKey, key)
      if (tag && isVisible(tag) && typeKeys.has(tag.type_key)) targets.add(fullKeyOf(tag))
    }
    for (const key of targets) {
      placed.get(key).push(bookmark)
      held.add(bookmark.id)
    }
  }

  const rowsByType = new Map()
  for (const tag of visible) {
    const heldByTag = placed.get(fullKeyOf(tag))
    if (heldByTag.length === 0) continue
    if (!rowsByType.has(tag.type_key)) rowsByType.set(tag.type_key, [])
    rowsByType.get(tag.type_key).push({ tag, held: heldByTag })
  }

  const orderedTypes = [...liveTypes].sort(
    (a, b) => a.sort_order - b.sort_order || compare.compare(a.key, b.key),
  )

  const groups = []
  const inbox = liveBookmarks.filter((bookmark) => !held.has(bookmark.id))
  if (inbox.length > 0) groups.push(inboxGroup(inbox))

  for (const type of orderedTypes) {
    const rows = rowsByType.get(type.key)
    if (!rows || rows.length === 0) continue
    groups.push(typeGroup(type, rows))
  }

  const tagCount = groups.reduce(
    (sum, group) => sum + (group.kind === 'type' ? group.tiles.length : 0),
    0,
  )
  return { groups, counts: { links: liveBookmarks.length, tags: tagCount } }
}

// A lane is a column, not a type. Split the groups left to right, as evenly as
// whole groups allow: four groups over three lanes reads 2 · 1 · 1.
export function lanesFor(groups, laneCount) {
  if (groups.length === 0) return []
  const requested = Number.isFinite(laneCount) ? laneCount : groups.length
  const count = Math.max(1, Math.min(groups.length, Math.floor(requested)))
  const base = Math.floor(groups.length / count)
  const extra = groups.length % count

  const lanes = []
  let index = 0
  for (let lane = 0; lane < count; lane++) {
    const take = base + (lane < extra ? 1 : 0)
    lanes.push({
      id: `lane:${lane + 1}`,
      // A lane is anonymous: the type group head is the label. The engine sees
      // no lane heads and gives the groups the room the name line would take.
      name: null,
      typeKey: null,
      items: groups.slice(index, index + take),
    })
    index += take
  }
  return lanes
}

// The coverage tier's floor plus one peek lane, capped by the groups there are.
export function laneCountFor(viewportWidth, groupCount) {
  if (groupCount <= 0) return 0
  return Math.min(groupCount, tierFor(viewportWidth).floor + 1)
}

export function lanesFrom(records, { laneCount } = {}) {
  const { groups, counts } = groupsFrom(records)
  return { groups, lanes: lanesFor(groups, laneCount ?? groups.length), counts }
}
