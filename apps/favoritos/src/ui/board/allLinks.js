// The landing page's flat list: every live link once, with the tags the board
// would show for it, then filtered and sorted. Pure, like tagLinks.js — the page
// already holds the records, so typing filters in memory.
//
// The tree that was considered first would have repeated a link under each tag.
// A flat list reads better for "all links": one row per link, the tags as a
// line inside it, and the type/tag filters do the grouping. The Types & tags
// board remains the grouped view.

import {
  DEFAULT_DIRECTION,
  rowComparator,
  rowFor,
} from './tagLinks.js'

// The tag filter's sentinel for "no visible tag". A tag key is `type:label`, so
// a bare word can never collide with one.
export const UNTAGGED = 'untagged'

// Invert the board's groups into bookmark -> tags, and collect the tag filter's
// options in board order. groupsFrom has already resolved merges, dropped
// archived tags and kept only tags that hold a live link; doing this from the
// groups means the list and the board cannot disagree about what is visible.
export function tagIndexFrom(groups = []) {
  const byBookmark = new Map()
  const options = []

  for (const group of groups) {
    if (group.kind !== 'type') continue
    for (const tile of group.tiles) {
      const tag = {
        key: tile.key,
        label: tile.label,
        typeKey: tile.typeKey,
        typeName: tile.typeName,
      }
      options.push(tag)
      for (const id of tile.bookmarkIds) {
        if (!byBookmark.has(id)) byBookmark.set(id, [])
        byBookmark.get(id).push(tag)
      }
    }
  }

  return { byBookmark, options }
}

// What a row's third line says. Kept here so the row and any count agree.
export function visitLabel(count) {
  if (!count) return 'no visits'
  return `${count} ${count === 1 ? 'visit' : 'visits'}`
}

// The bookmark's title is clamped by the API; matching that here keeps the
// field and the stored value from disagreeing about a very long paste.
export const TITLE_MAX = 512

// A rename writes only the title, and only when it really changes: opening the
// field and leaving it alone must not bump the revision. An empty draft is not
// a mistake — the row falls back to the monogram and the domain, so clearing
// the field is how a link goes back to its default name.
export function renamePatch(storedTitle, draft) {
  const title = String(draft ?? '').slice(0, TITLE_MAX).trim()
  return title === String(storedTitle ?? '') ? null : { title }
}

export function allLinksFrom(
  { groups = [], bookmarks = [] } = {},
  {
    query = '',
    typeKey = 'all',
    tagKey = 'all',
    sortKey = 'added',
    direction = DEFAULT_DIRECTION[sortKey] ?? 'desc',
  } = {},
) {
  const { byBookmark, options } = tagIndexFrom(groups)
  const needle = String(query ?? '').trim().toLowerCase()

  let total = 0
  const rows = []

  for (const bookmark of bookmarks) {
    if (bookmark.deleted_at) continue
    total += 1

    const tags = byBookmark.get(bookmark.id) ?? []
    if (typeKey !== 'all' && !tags.some((tag) => tag.typeKey === typeKey)) continue

    if (tagKey !== 'all') {
      if (tagKey === UNTAGGED) {
        if (tags.length > 0) continue
      } else if (!tags.some((tag) => tag.key === tagKey)) {
        continue
      }
    }

    const row = rowFor(bookmark)
    row.tags = tags

    if (needle) {
      // A tag match is a match: searching "work" should find the links tagged
      // work, not only those whose URL happens to contain it.
      const haystack = [
        row.title,
        row.name,
        row.url,
        row.description,
        ...tags.map((tag) => `${tag.key} ${tag.label} ${tag.typeName}`),
      ]
        .join('\n')
        .toLowerCase()
      if (!haystack.includes(needle)) continue
    }

    rows.push(row)
  }

  rows.sort(rowComparator(sortKey, direction))
  return { rows, total, options }
}
