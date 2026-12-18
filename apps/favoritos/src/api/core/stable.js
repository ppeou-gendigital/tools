// Deterministic serialisation. Keys are sorted at every level, so two values
// that mean the same thing produce the same bytes. Everything that hashes or
// compares a document goes through this, never through JSON.stringify directly.

export function stableStringify(value) {
  return JSON.stringify(sortValue(value))
}

export function sortValue(value) {
  if (Array.isArray(value)) return value.map(sortValue)
  if (value === null || typeof value !== 'object') return value
  const out = {}
  for (const key of Object.keys(value).sort()) out[key] = sortValue(value[key])
  return out
}

// Order-insensitive deep equality, built on the same canonical form.
export function sameValue(a, b) {
  return stableStringify(a) === stableStringify(b)
}

export function sortedUnique(values) {
  return [...new Set(values)].sort()
}
