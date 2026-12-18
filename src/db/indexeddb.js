// IndexedDB adapter. It implements the same contract as db/memory.js, and the
// shared contract suite runs against both.
//
// Transactions are snapshot-based. A transaction reads every store, runs the
// work against an in-memory copy (so a handler may await, e.g. crypto.subtle
// hashing, without IndexedDB committing underneath it), then writes only the
// records that changed back in one real IndexedDB transaction. If the work
// throws, nothing is written; if the write fails, IndexedDB rolls the whole
// transaction back. That gives the API the same all-or-nothing semantics on
// disk that it has in memory.

import { INDEXES, NAMESPACES, compareValues, keyField } from './store.js'
import { createMemoryStore } from './memory.js'

const DB_VERSION = 1
const clone = (value) => (value === undefined ? undefined : structuredClone(value))

function requestOf(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

function doneOf(transaction) {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve()
    transaction.onabort = () => reject(transaction.error ?? new Error('transaction aborted'))
    transaction.onerror = () => reject(transaction.error)
  })
}

// Enough to detect a record that did not change; the key order of a record is
// stable across the clone round trip IndexedDB performs.
function sameValue(a, b) {
  return JSON.stringify(a) === JSON.stringify(b)
}

function rowOf(namespace, key, value) {
  return namespace === 'meta' ? { key, value } : value
}

function pairOf(namespace, record) {
  return [record[keyField(namespace)], namespace === 'meta' ? clone(record.value) : clone(record)]
}

export function createIndexedDbStore({
  name = 'favoritos',
  factory = globalThis.indexedDB,
  version = DB_VERSION,
} = {}) {
  if (!factory) throw new Error('createIndexedDbStore needs indexedDB; pass a factory outside the browser')

  let db = null
  let opening = null
  let inTransaction = false
  let queue = Promise.resolve()

  function open() {
    if (db) return Promise.resolve(db)
    if (opening) return opening

    opening = new Promise((resolve, reject) => {
      const request = factory.open(name, version)

      request.onupgradeneeded = () => {
        const database = request.result
        for (const namespace of NAMESPACES) {
          const store = database.objectStoreNames.contains(namespace)
            ? request.transaction.objectStore(namespace)
            : database.createObjectStore(namespace, { keyPath: keyField(namespace) })
          for (const [indexName, spec] of Object.entries(INDEXES[namespace])) {
            if (!store.indexNames.contains(indexName)) {
              store.createIndex(indexName, spec.keys.length === 1 ? spec.keys[0] : spec.keys, {
                unique: false,
                multiEntry: spec.multiEntry === true,
              })
            }
          }
        }
      }

      request.onsuccess = () => {
        db = request.result
        // Another tab wants to upgrade: close so it is not blocked. The next
        // call reopens at the new version.
        db.onversionchange = () => {
          db.close()
          db = null
          opening = null
        }
        resolve(db)
      }
      request.onerror = () => reject(request.error)
      request.onblocked = () => reject(new Error(`indexedDB "${name}" is blocked by another connection`))
    })

    return opening
  }

  async function readAll() {
    const database = await open()
    const transaction = database.transaction(NAMESPACES, 'readonly')
    const done = doneOf(transaction)
    const reads = NAMESPACES.map((namespace) => requestOf(transaction.objectStore(namespace).getAll()))
    const rows = await Promise.all(reads)
    await done
    return Object.fromEntries(NAMESPACES.map((namespace, index) => [namespace, rows[index]]))
  }

  // The shape db/memory.js accepts as a seed, and returns from dump().
  function seedOf(rows) {
    const seed = {}
    for (const namespace of NAMESPACES) seed[namespace] = rows[namespace].map((record) => pairOf(namespace, record))
    return seed
  }

  async function dump() {
    const rows = await readAll()
    const out = {}
    for (const namespace of NAMESPACES) {
      out[namespace] = rows[namespace]
        .map((record) => pairOf(namespace, record))
        .sort((a, b) => compareValues(a[0], b[0]))
    }
    return out
  }

  async function view() {
    return createMemoryStore(await dump())
  }

  // Writes only what differs from the snapshot the transaction started with.
  async function commit(base, next) {
    const writes = []
    const deletes = []

    for (const namespace of NAMESPACES) {
      const before = new Map(base[namespace])
      const after = new Map(next[namespace])
      for (const [key, value] of after) {
        if (!before.has(key) || !sameValue(before.get(key), value)) {
          writes.push([namespace, key, value])
        }
      }
      for (const key of before.keys()) {
        if (!after.has(key)) deletes.push([namespace, key])
      }
    }

    if (writes.length === 0 && deletes.length === 0) return

    const database = await open()
    const transaction = database.transaction(NAMESPACES, 'readwrite')
    const done = doneOf(transaction)
    for (const [namespace, key, value] of writes) {
      transaction.objectStore(namespace).put(rowOf(namespace, key, value))
    }
    for (const [namespace, key] of deletes) {
      transaction.objectStore(namespace).delete(key)
    }
    await done
  }

  async function get(namespace, id) {
    const database = await open()
    const transaction = database.transaction(namespace, 'readonly')
    const done = doneOf(transaction)
    const record = await requestOf(transaction.objectStore(namespace).get(id))
    await done
    if (!record) return null
    return namespace === 'meta' ? clone(record.value) : clone(record)
  }

  async function put(namespace, record) {
    const key = record[keyField(namespace)]
    if (!key) throw new Error(`record for ${namespace} has no ${keyField(namespace)}`)

    const database = await open()
    const transaction = database.transaction(namespace, 'readwrite')
    const done = doneOf(transaction)
    transaction.objectStore(namespace).put(clone(record))
    await done
    return clone(record)
  }

  async function remove(namespace, id) {
    if ((await get(namespace, id)) === null) return false

    const database = await open()
    const transaction = database.transaction(namespace, 'readwrite')
    const done = doneOf(transaction)
    transaction.objectStore(namespace).delete(id)
    await done
    return true
  }

  async function getMeta(metaName) {
    return get('meta', metaName)
  }

  async function setMeta(metaName, value) {
    const database = await open()
    const transaction = database.transaction('meta', 'readwrite')
    const done = doneOf(transaction)
    transaction.objectStore('meta').put({ key: metaName, value: clone(value) })
    await done
    return clone(value)
  }

  async function runTransaction(work) {
    const base = await dump()
    const working = createMemoryStore(base)
    // The working store owns the real transaction semantics: it snapshots and
    // restores on throw. This layer only decides whether to persist the result.
    const result = await working.transaction(work)
    await commit(base, working.dump())
    return result
  }

  // One transaction at a time, and nested calls are refused the way the memory
  // adapter refuses them. The API already serialises writes; this guards the
  // adapter when something else drives it.
  function transaction(work) {
    if (inTransaction) return Promise.reject(new Error('nested transaction'))
    const run = queue.then(async () => {
      inTransaction = true
      try {
        return await runTransaction(work)
      } finally {
        inTransaction = false
      }
    })
    queue = run.then(
      () => {},
      () => {},
    )
    return run
  }

  return {
    get,
    put,
    remove,
    async list(namespace, options) {
      return (await view()).list(namespace, options)
    },
    async findBookmarkByUrlHash(hash) {
      return (await view()).findBookmarkByUrlHash(hash)
    },
    async findTagByFullKey(fullKey) {
      return (await view()).findTagByFullKey(fullKey)
    },
    async findBookmarksByTagKey(fullKey) {
      return (await view()).findBookmarksByTagKey(fullKey)
    },
    getMeta,
    setMeta,
    dump,
    transaction,
    indexes: INDEXES,
    // Exposed so part 2's settings screen can offer "reset database".
    async close() {
      if (db) db.close()
      db = null
      opening = null
    },
  }
}

export async function deleteIndexedDb(name, factory = globalThis.indexedDB) {
  await new Promise((resolve, reject) => {
    const request = factory.deleteDatabase(name)
    request.onsuccess = () => resolve()
    request.onerror = () => reject(request.error)
    request.onblocked = () => resolve()
  })
}
