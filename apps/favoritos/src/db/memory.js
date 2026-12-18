// Map-backed adapter. It is a real implementation, not a stub: the API test
// suite runs entirely against this, and part 2's IndexedDB adapter must pass the
// same contract suite.

import { compareValues, INDEXES, inRange, indexValues, keyField, NAMESPACES } from './store.js'

// Records cross the adapter boundary as clones, always.
const clone = (value) => (value === undefined ? undefined : structuredClone(value))

function emptyState() {
  const state = {}
  for (const namespace of NAMESPACES) state[namespace] = new Map()
  return state
}

export function createMemoryStore(seed = null) {
  let state = emptyState()
  let inTransaction = false

  if (seed) for (const namespace of NAMESPACES) for (const [key, record] of seed[namespace] ?? []) state[namespace].set(key, clone(record))

  function read(record) {
    return record ? clone(record) : null
  }

  function require(namespace) {
    const store = state[namespace]
    if (!store) throw new Error(`unknown store ${namespace}`)
    return store
  }

  function get(namespace, id) {
    return read(require(namespace).get(id))
  }

  function put(namespace, record) {
    const key = record[keyField(namespace)]
    if (!key) throw new Error(`record for ${namespace} has no ${keyField(namespace)}`)
    require(namespace).set(key, clone(record))
    return clone(record)
  }

  function remove(namespace, id) {
    return require(namespace).delete(id)
  }

  function list(namespace, { index = null, range = null, limit = null, descending = false } = {}) {
    const store = require(namespace)
    let rows = []
    for (const record of store.values()) {
      if (index) {
        const values = indexValues(record, index, namespace)
        if (!values.some((value) => inRange(value, range))) continue
        rows.push({ record, value: values[0] })
      } else {
        rows.push({ record, value: record[keyField(namespace)] })
      }
    }
    rows.sort((a, b) => compareValues(a.value, b.value) || compareValues(a.record[keyField(namespace)], b.record[keyField(namespace)]))
    if (descending) rows.reverse()
    if (limit !== null) rows = rows.slice(0, limit)
    return rows.map((row) => clone(row.record))
  }

  function findBookmarkByUrlHash(hash) {
    for (const record of require('bookmarks').values()) {
      if (record.url_hash === hash) return clone(record)
    }
    return null
  }

  function findTagByFullKey(fullKey) {
    const index = fullKey.indexOf(':')
    if (index < 0) return null
    const type_key = fullKey.slice(0, index)
    const label = fullKey.slice(index + 1)
    for (const record of require('tags').values()) {
      if (record.type_key === type_key && record.label === label) return clone(record)
    }
    return null
  }

  function findBookmarksByTagKey(fullKey) {
    const out = []
    for (const record of require('bookmarks').values()) {
      if (Array.isArray(record.tag_keys) && record.tag_keys.includes(fullKey)) out.push(clone(record))
    }
    return out
  }

  function getMeta(name) {
    const value = require('meta').get(name)
    return value === undefined ? null : clone(value)
  }

  function setMeta(name, value) {
    require('meta').set(name, clone(value))
    return clone(value)
  }

  function dump() {
    const out = {}
    for (const namespace of NAMESPACES) {
      out[namespace] = [...state[namespace].entries()]
        .sort((a, b) => compareValues(a[0], b[0]))
        .map(([key, value]) => [key, clone(value)])
    }
    return out
  }

  // A transaction snapshots, runs, and restores on throw. Nested transactions are
  // refused rather than silently flattened: a service method owns one transaction
  // and never calls another service method inside it.
  async function transaction(fn) {
    if (inTransaction) throw new Error('nested transaction')
    const snapshot = dump()
    inTransaction = true
    try {
      const tx = {
        get,
        put,
        remove,
        list,
        findBookmarkByUrlHash,
        findTagByFullKey,
        findBookmarksByTagKey,
        getMeta,
        setMeta,
      }
      return await fn(tx)
    } catch (error) {
      state = emptyState()
      for (const namespace of NAMESPACES) {
        for (const [key, record] of snapshot[namespace]) state[namespace].set(key, record)
      }
      throw error
    } finally {
      inTransaction = false
    }
  }

  return {
    get,
    put,
    remove,
    list,
    findBookmarkByUrlHash,
    findTagByFullKey,
    findBookmarksByTagKey,
    getMeta,
    setMeta,
    dump,
    transaction,
    indexes: INDEXES,
  }
}
