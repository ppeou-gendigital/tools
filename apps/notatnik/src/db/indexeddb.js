// The only storage surface in the app. Documents, file handles, workspaces and
// the session snapshot live here; preferences live in chrome.storage.

const DB_NAME = 'notatnik'
const VERSION = 2

const STORES = {
  docs: { keyPath: 'id' },
  handles: { keyPath: 'id' },
  workspaces: { keyPath: 'id' },
  recents: { keyPath: 'id' },
  compares: { keyPath: 'id' },
  session: { keyPath: 'key' },
}

function requestToPromise(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

export function createIndexedDb(factory = globalThis.indexedDB) {
  let dbPromise = null

  function open() {
    if (!factory) return Promise.reject(new Error('IndexedDB is not available'))
    if (dbPromise) return dbPromise
    dbPromise = new Promise((resolve, reject) => {
      const request = factory.open(DB_NAME, VERSION)
      request.onupgradeneeded = () => {
        const db = request.result
        for (const [name, options] of Object.entries(STORES)) {
          if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, options)
        }
      }
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
      request.onblocked = () => reject(new Error('IndexedDB upgrade is blocked'))
    })
    return dbPromise
  }

  async function withStore(name, mode, action) {
    const db = await open()
    return new Promise((resolve, reject) => {
      const tx = db.transaction(name, mode)
      let result
      try {
        result = action(tx.objectStore(name))
      } catch (error) {
        reject(error)
        return
      }
      tx.oncomplete = () => resolve(result)
      tx.onerror = () => reject(tx.error)
      tx.onabort = () => reject(tx.error ?? new Error('Transaction aborted'))
    })
  }

  return {
    async all(name) {
      const db = await open()
      return requestToPromise(db.transaction(name, 'readonly').objectStore(name).getAll())
    },
    async get(name, key) {
      const db = await open()
      return requestToPromise(db.transaction(name, 'readonly').objectStore(name).get(key))
    },
    async put(name, value) {
      await withStore(name, 'readwrite', (store) => store.put(value))
      return value
    },
    async putMany(name, values) {
      await withStore(name, 'readwrite', (store) => {
        for (const value of values) store.put(value)
      })
      return values
    },
    async del(name, key) {
      await withStore(name, 'readwrite', (store) => store.delete(key))
    },
    async delMany(name, keys) {
      await withStore(name, 'readwrite', (store) => {
        for (const key of keys) store.delete(key)
      })
    },
    async clear(name) {
      await withStore(name, 'readwrite', (store) => store.clear())
    },
    async close() {
      if (!dbPromise) return
      const db = await dbPromise
      db.close()
      dbPromise = null
    },
  }
}

export const STORE_NAMES = Object.keys(STORES)
