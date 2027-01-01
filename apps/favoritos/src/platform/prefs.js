// UI preferences. The board only needs a theme today, but the shape is the one
// board prefs (unit mode, unit, lane gap, head style) will use later: named keys
// with defaults, stored in chrome.storage.local, localStorage on the dev server.

export const PREFS_KEY = 'favoritos:prefs'

export const DEFAULT_PREFS = Object.freeze({ theme: 'system' })

function localStorageArea(storageKey) {
  return {
    async get() {
      try {
        const raw = globalThis.localStorage?.getItem(storageKey)
        return raw ? JSON.parse(raw) : {}
      } catch {
        return {}
      }
    },
    async set(patch) {
      try {
        const raw = globalThis.localStorage?.getItem(storageKey)
        const all = raw ? JSON.parse(raw) : {}
        globalThis.localStorage?.setItem(storageKey, JSON.stringify({ ...all, ...patch }))
      } catch {
        // A private window with storage disabled still gets a working board.
      }
    },
  }
}

export function createPrefs({
  storage = globalThis.chrome?.storage?.local ?? null,
  storageKey = PREFS_KEY,
  defaults = DEFAULT_PREFS,
} = {}) {
  const area = storage ?? localStorageArea(storageKey)

  return {
    async get(key) {
      const all = (await area.get(key)) ?? {}
      return Object.prototype.hasOwnProperty.call(all, key) ? all[key] : (defaults[key] ?? null)
    },

    async set(key, value) {
      await area.set({ [key]: value })
      return value
    },
  }
}
