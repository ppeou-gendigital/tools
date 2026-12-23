// The full Tabler outline set, loaded on demand. The generated JSON carries the
// SVG body plus the category and aliases, so search can match "launch" and find
// the rocket, not only the name.

let pending = null

export function loadIconCatalog() {
  if (!pending) {
    pending = import('../../generated/tabler-catalog.json')
      .then((module) => module.default ?? module)
      .catch((cause) => {
        // A failed load is retryable: the next open tries again.
        pending = null
        throw cause
      })
  }
  return pending
}

// Case-insensitive; every word has to appear somewhere in the name, category or
// aliases. Returns the names in catalog order, capped for rendering.
export function filterCatalog(catalog, query, limit = 96) {
  const names = Object.keys(catalog ?? {})
  const tokens = String(query ?? '')
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)

  if (!tokens.length) return { shown: names.slice(0, limit), total: names.length }

  const shown = []
  let total = 0
  for (const name of names) {
    const entry = catalog[name]
    const haystack = `${name} ${entry?.category ?? ''} ${(entry?.tags ?? []).join(' ')}`.toLowerCase()
    if (!tokens.every((token) => haystack.includes(token))) continue
    total += 1
    if (shown.length < limit) shown.push(name)
  }
  return { shown, total }
}
