// The Frequent strip's groups: a named list of saved bookmark ids. Pure, like
// the rest of the page: the store is read once by App, and this module only
// decides what a group means, which links are still alive, and how a pin moves.
//
// A pin is a bookmark id, never a copied URL: a renamed bookmark renames in the
// strip, a deleted one drops out, and restoring it brings the pin back. The
// click still goes through the same bookmark-open path as a row, so a visit is
// a visit.

import { rowFor } from './tagLinks.js'

export const GROUP_NAME_MAX = 40
export const GROUP_ID_MAX = 32

export const EMPTY_PINS = Object.freeze({ groups: Object.freeze([]) })

const ID = /^[a-z0-9][a-z0-9-]*$/i

// Names are typed by a person; ids are made from them and stay put when the
// name changes. Keep both finite and predictable.
function cleanName(value) {
  return String(value ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, GROUP_NAME_MAX)
}

function slugFor(name, used) {
  const base = String(name ?? '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, GROUP_ID_MAX)
  const slug = base || 'group'

  let id = slug
  let suffix = 2
  while (used.has(id)) {
    id = `${slug}-${suffix}`
    suffix += 1
  }
  return id
}

// Anything missing or malformed falls back to the empty strip; a valid group is
// kept as authored, with duplicate ids and repeated links dropped rather than
// rewritten.
export function normalizePinConfig(input) {
  const raw = input && typeof input === 'object' ? input : {}
  const groups = []
  const seenIds = new Set()

  for (const group of Array.isArray(raw.groups) ? raw.groups : []) {
    if (!group || typeof group !== 'object') continue

    const id = String(group.id ?? '').trim()
    if (!ID.test(id) || seenIds.has(id)) continue

    const name = cleanName(group.name) || id
    const links = []
    const seenLinks = new Set()
    for (const link of Array.isArray(group.links) ? group.links : []) {
      const value = String(link ?? '').trim()
      if (!value || seenLinks.has(value)) continue
      seenLinks.add(value)
      links.push(value)
    }

    seenIds.add(id)
    groups.push({ id, name, links })
  }

  return { groups }
}

export function addGroup(config, name) {
  const text = cleanName(name)
  const current = normalizePinConfig(config)
  if (!text) return { config: current, group: null }

  const id = slugFor(text, new Set(current.groups.map((group) => group.id)))
  const group = { id, name: text, links: [] }
  return { config: { groups: [...current.groups, group] }, group }
}

export function renameGroup(config, groupId, name) {
  const text = cleanName(name)
  const current = normalizePinConfig(config)
  if (!text) return current
  return {
    groups: current.groups.map((group) =>
      group.id === groupId ? { ...group, name: text } : group,
    ),
  }
}

export function removeGroup(config, groupId) {
  const current = normalizePinConfig(config)
  return { groups: current.groups.filter((group) => group.id !== groupId) }
}

// Groups and pins are both plain arrays, so "up" and "down" are one swap.
function move(list, from, delta) {
  const to = from + delta
  if (from < 0 || to < 0 || to >= list.length) return list
  const next = [...list]
  const [item] = next.splice(from, 1)
  next.splice(to, 0, item)
  return next
}

export function moveGroup(config, groupId, delta) {
  const current = normalizePinConfig(config)
  const index = current.groups.findIndex((group) => group.id === groupId)
  if (index < 0) return current
  return { groups: move(current.groups, index, delta) }
}

export function togglePin(config, groupId, bookmarkId) {
  const current = normalizePinConfig(config)
  const id = String(bookmarkId ?? '').trim()
  if (!id) return current

  return {
    groups: current.groups.map((group) => {
      if (group.id !== groupId) return group
      const pinned = group.links.includes(id)
      return {
        ...group,
        links: pinned
          ? group.links.filter((link) => link !== id)
          : [...group.links, id],
      }
    }),
  }
}

export function removePin(config, groupId, bookmarkId) {
  const current = normalizePinConfig(config)
  return {
    groups: current.groups.map((group) =>
      group.id === groupId
        ? { ...group, links: group.links.filter((link) => link !== bookmarkId) }
        : group,
    ),
  }
}

export function movePin(config, groupId, bookmarkId, delta) {
  const current = normalizePinConfig(config)
  return {
    groups: current.groups.map((group) => {
      if (group.id !== groupId) return group
      const index = group.links.indexOf(bookmarkId)
      if (index < 0) return group
      return { ...group, links: move(group.links, index, delta) }
    }),
  }
}

export function pinnedGroupIds(config, bookmarkId) {
  const current = normalizePinConfig(config)
  return current.groups
    .filter((group) => group.links.includes(bookmarkId))
    .map((group) => group.id)
}

// The strip and Settings both need the links a group actually shows. Deleted
// and unknown ids are filtered here, not pruned from the config: a restore
// should bring the pin back, and a bookmark deleted by mistake is not a reason
// to forget that someone pinned it.
export function groupRows(config, bookmarks = []) {
  const live = new Map(
    bookmarks
      .filter((bookmark) => bookmark && !bookmark.deleted_at)
      .map((bookmark) => [bookmark.id, bookmark]),
  )

  return normalizePinConfig(config).groups.map((group) => ({
    id: group.id,
    name: group.name,
    links: group.links
      .map((id) => live.get(id))
      .filter(Boolean)
      .map((bookmark) => rowFor(bookmark)),
  }))
}

// A group with nothing alive is not a section worth a 40px strip; Settings
// still shows it so it can be filled or removed.
export function visibleGroups(rows) {
  return rows.filter((group) => group.links.length > 0)
}

// Scroll is remembered in document coordinates; a group edit can make the old
// offset longer than the strip.
export function clampScroll(value, maxScroll) {
  const limit = Number.isFinite(Number(maxScroll))
    ? Math.max(0, Math.floor(Number(maxScroll)))
    : 0
  const offset = Number.isFinite(Number(value)) ? Math.floor(Number(value)) : 0
  return Math.max(0, Math.min(offset, limit))
}
