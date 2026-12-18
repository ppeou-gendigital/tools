// What the board shows, derived from the store records. No DOM and no API
// calls: the page reads once and this turns the records into lanes, groups and
// tiles.
//
// A lane is a tag type, a group is a tag, a tile is a bookmark. A bookmark with
// three tags appears in three groups: that is the point of tags over folders.
// Anything no visible group holds — untagged, archived-only, or pointing at a
// key that no longer resolves — lands in the Inbox lane.

const MAX_REDIRECTS = 3

const fullKeyOf = (tag) => `${tag.type_key}:${tag.label}`

function collator() {
  return new Intl.Collator('en', { sensitivity: 'base', numeric: true })
}

function domainOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return ''
  }
}

function monogramOf(name, domain) {
  const word = (String(name ?? '').match(/[A-Za-z0-9]+/)?.[0] ?? domain.match(/[A-Za-z0-9]+/)?.[0] ?? '?')
    .slice(0, 2)
  return word.charAt(0).toUpperCase() + word.slice(1)
}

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

export function tileFor(bookmark) {
  const domain = domainOf(bookmark.url)
  const title = String(bookmark.title ?? '').trim()
  const name = title || domain || bookmark.url
  const content = String(bookmark.description ?? '').trim()
  // An untitled link already shows its domain as the name; repeating it as the
  // detail would be the same string twice on one tile.
  const detail = title ? domain : ''

  return {
    ref: bookmark.id,
    // A plain link is a destination mark, the doc's xs footprint: the monogram
    // is the tile. Only a description earns the wide tile, because the content
    // region is the one thing an xs mark cannot print.
    size: content ? '4x2' : 'xs',
    name,
    detail,
    content: content || null,
    url: bookmark.url,
    title,
    domain,
    monogram: monogramOf(title || domain, domain),
    aria: [name, detail, 'opens in a new tab'].filter(Boolean).join(' · '),
    updatedAt: bookmark.updated_at,
  }
}

export function lanesFrom({ types = [], tags = [], bookmarks = [] } = {}) {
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
    .sort((a, b) => compare.compare(fullKeyOf(a), fullKeyOf(b)))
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

  const newestFirst = (a, b) => b.updated_at.localeCompare(a.updated_at) || b.id.localeCompare(a.id)
  const groupFor = (tag) => {
    const tiles = placed.get(fullKeyOf(tag)).sort(newestFirst).map(tileFor)
    return {
      id: `tag:${fullKeyOf(tag)}`,
      key: fullKeyOf(tag),
      name: tag.label.replace(/-/g, ' '),
      aside: `${tiles.length} ${tiles.length === 1 ? 'link' : 'links'}`,
      tiles,
    }
  }

  const groupsByType = new Map()
  for (const tag of visible) {
    if (placed.get(fullKeyOf(tag)).length === 0) continue
    if (!groupsByType.has(tag.type_key)) groupsByType.set(tag.type_key, [])
    groupsByType.get(tag.type_key).push(groupFor(tag))
  }

  const orderedTypes = [...liveTypes].sort(
    (a, b) => a.sort_order - b.sort_order || compare.compare(a.key, b.key),
  )

  const lanes = []
  const inbox = liveBookmarks.filter((bookmark) => !held.has(bookmark.id)).sort(newestFirst).map(tileFor)
  if (inbox.length > 0) {
    lanes.push({
      id: 'inbox',
      name: 'Inbox',
      typeKey: null,
      items: [{ id: 'inbox', key: null, name: null, aside: '', tiles: inbox }],
    })
  }

  for (const type of orderedTypes) {
    const items = groupsByType.get(type.key)
    if (!items || items.length === 0) continue
    lanes.push({ id: `type:${type.key}`, name: type.name, typeKey: type.key, items })
  }

  const tagCount = lanes.reduce((sum, lane) => sum + (lane.typeKey ? lane.items.length : 0), 0)
  return { lanes, counts: { links: liveBookmarks.length, tags: tagCount } }
}
