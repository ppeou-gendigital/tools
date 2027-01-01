// The persistence contract. Every adapter (memory now, IndexedDB in part 2)
// implements exactly these methods, and `db/contract.test.js` runs against both.
//
// Records are plain objects and always cross the boundary as clones: mutating
// what an adapter returned must never change what it stored.
//
//   get(store, id)                  -> record | null
//   put(store, record)              -> record
//   remove(store, id)               -> boolean        (hard delete: purge only)
//   list(store, { index, range, limit }) -> record[]  (sorted)
//   findBookmarkByUrlHash(hash)     -> record | null  (live or tombstone)
//   findTagByFullKey(fullKey)       -> record | null  (any tag, any state)
//   findBookmarksByTagKey(fullKey)  -> record[]
//   getMeta(name) / setMeta(name, value)
//   transaction(fn)                 -> fn(tx) result; commit on resolve, rollback on throw
//   dump()                          -> every store, for export and test capture
//
// Stores: 'types' (key = type key), 'tags' (key = id), 'bookmarks' (key = id),
// 'meta' (key = name). Uniqueness of (type_key, label) among live tags is a
// write-path rule, not a unique index: tombstones keep the pair they held.

export const NAMESPACES = ['types', 'tags', 'bookmarks', 'meta']

export const INDEXES = {
  bookmarks: {
    url_hash: { keys: ['url_hash'] },
    updated_at: { keys: ['updated_at'] },
    deleted_at: { keys: ['deleted_at'] },
    tag_keys: { keys: ['tag_keys'], multiEntry: true },
  },
  tags: {
    type_key: { keys: ['type_key'] },
    updated_at: { keys: ['updated_at'] },
    deleted_at: { keys: ['deleted_at'] },
    type_label: { keys: ['type_key', 'label'] },
  },
  types: {
    deleted_at: { keys: ['deleted_at'] },
  },
  meta: {},
}

export function keyField(namespace) {
  return namespace === 'types' || namespace === 'meta' ? 'key' : 'id'
}

export function indexValues(record, indexName, namespace) {
  const spec = INDEXES[namespace]?.[indexName]
  if (!spec) throw new Error(`unknown index ${namespace}.${indexName}`)
  const value = spec.keys.reduce((current, key) => (current == null ? undefined : current[key]), record)
  if (value === undefined) return []
  if (spec.multiEntry && Array.isArray(value)) return value
  return [value]
}

export function inRange(value, range) {
  if (!range) return true
  if (range.eq !== undefined && value !== range.eq) return false
  if (range.gte !== undefined && value < range.gte) return false
  if (range.lte !== undefined && value > range.lte) return false
  if (range.gt !== undefined && !(value > range.gt)) return false
  if (range.lt !== undefined && !(value < range.lt)) return false
  if (range.prefix !== undefined && !String(value).startsWith(range.prefix)) return false
  return true
}

export function compareValues(a, b) {
  if (a === b) return 0
  if (a === undefined || a === null) return -1
  if (b === undefined || b === null) return 1
  return a < b ? -1 : 1
}
