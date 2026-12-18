// A full key is `type_key:label`. It is derived from the tag, never stored on
// it, and it is the value bookmarks hold and merge redirects point at.

const FULL_KEY = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*:[a-z0-9]+(?:-[a-z0-9]+)*$/

export const MAX_REDIRECT_HOPS = 3

export function makeFullKey(typeKey, label) {
  return `${typeKey}:${label}`
}

export function isFullKey(value) {
  return typeof value === 'string' && value.length <= 64 && FULL_KEY.test(value)
}

export function parseFullKey(value) {
  if (!isFullKey(value)) return null
  const index = value.indexOf(':')
  return { type_key: value.slice(0, index), label: value.slice(index + 1) }
}

export function fullKeyOf(tag) {
  return makeFullKey(tag.type_key, tag.label)
}

// Follows `merged_into` at most MAX_REDIRECT_HOPS times. `byKey` maps a live
// full key to its tag. Returns the tag it lands on, or null for a dead end.
export function resolveThrough(fullKey, byKey) {
  let current = byKey.get(fullKey) ?? null
  let hops = 0
  while (current && current.merged_into) {
    if (hops >= MAX_REDIRECT_HOPS) return null
    const next = byKey.get(current.merged_into)
    if (!next || next.id === current.id) return null
    current = next
    hops += 1
  }
  return current
}

// Map of full key -> live tag, the lookup every resolver uses. Tombstoned tags
// are absent: a tombstone must never be reached through a redirect.
export function buildKeyIndex(tags) {
  const index = new Map()
  for (const tag of tags) if (!tag.deleted_at) index.set(fullKeyOf(tag), tag)
  return index
}

// Resolves a list of keys to the tags they land on. Returns the resolved full
// keys (deduped, sorted) plus the ones that resolve to nothing, so callers can
// decide between failing and repairing.
export function normalizeKeys(keys, index) {
  const resolved = new Set()
  const missing = []
  for (const key of keys ?? []) {
    const tag = resolveThrough(key, index)
    if (!tag) missing.push(key)
    else resolved.add(fullKeyOf(tag))
  }
  return { keys: [...resolved].sort(), missing }
}
