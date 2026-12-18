// The tag table's rows, search and sort. Pure, like the board model: the page
// has the records already, so a keystroke filters in memory and never waits on
// the store.

const COLLATOR = new Intl.Collator('en', { sensitivity: 'base', numeric: true })

export const SORT_KEYS = ['added', 'name', 'url', 'visits']

// Clicking a new column starts from the direction that column is usually read
// in; clicking the active one reverses it.
export const DEFAULT_DIRECTION = {
  added: 'desc',
  name: 'asc',
  url: 'asc',
  visits: 'desc',
}

export const SORT_LABEL = {
  added: 'Added',
  name: 'Name',
  url: 'URL',
  visits: 'Visits',
}

function domainOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return ''
  }
}

function monogramOf(name) {
  const word = (String(name ?? '').match(/[A-Za-z0-9]+/)?.[0] ?? '?').slice(0, 2)
  return word.charAt(0).toUpperCase() + word.slice(1)
}

export function rowFor(bookmark) {
  const title = String(bookmark.title ?? '').trim()
  const domain = domainOf(bookmark.url)
  const name = title || domain || bookmark.url
  const description = String(bookmark.description ?? '').trim()

  return {
    id: bookmark.id,
    ref: bookmark.id,
    title,
    name,
    url: bookmark.url,
    domain,
    description,
    monogram: monogramOf(title || domain),
    openCount: Number(bookmark.open_count) || 0,
    lastOpenedAt: bookmark.last_opened_at ?? '',
    addedAt: bookmark.created_at ?? '',
    addedLabel: (bookmark.created_at ?? '').slice(0, 10) || '—',
  }
}

// The row order is shared with the landing list, so it is exported rather than
// copied: "newest", "most visited" and their tie-breaks must mean one thing.
export function rowComparator(key, direction) {
  const sign = direction === 'asc' ? 1 : -1
  switch (key) {
    case 'name':
      return (a, b) =>
        sign *
        (COLLATOR.compare(a.name, b.name) ||
          COLLATOR.compare(a.url, b.url) ||
          a.id.localeCompare(b.id))
    case 'url':
      return (a, b) =>
        sign *
        (COLLATOR.compare(a.url, b.url) ||
          COLLATOR.compare(a.name, b.name) ||
          a.id.localeCompare(b.id))
    case 'visits':
      return (a, b) =>
        sign *
        (a.openCount - b.openCount ||
          a.lastOpenedAt.localeCompare(b.lastOpenedAt) ||
          COLLATOR.compare(a.name, b.name) ||
          a.id.localeCompare(b.id))
    case 'added':
    default:
      return (a, b) =>
        sign * (a.addedAt.localeCompare(b.addedAt) || a.id.localeCompare(b.id))
  }
}

export function linkRows({
  bookmarks = [],
  ids = null,
  query = '',
  sortKey = 'added',
  direction = DEFAULT_DIRECTION[sortKey] ?? 'desc',
} = {}) {
  const wanted = ids == null ? null : new Set(ids)
  const needle = String(query ?? '').trim().toLowerCase()

  const rows = []
  for (const bookmark of bookmarks) {
    if (bookmark.deleted_at) continue
    if (wanted && !wanted.has(bookmark.id)) continue

    const row = rowFor(bookmark)
    if (needle) {
      const haystack = `${row.title}\n${row.url}\n${row.description}`.toLowerCase()
      if (!haystack.includes(needle)) continue
    }
    rows.push(row)
  }

  rows.sort(rowComparator(sortKey, direction))
  return rows
}
