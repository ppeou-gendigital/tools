// Preferences are small and read on boot, so chrome.storage.local (or
// localStorage on the dev server) is enough. Everything else is in IndexedDB.

export const DEFAULT_PREFS = {
  theme: 'system',
  // { lat, lon } for the sunrise/sunset theme; null means "not set yet".
  sunriseLocation: null,
  fontSize: 13,
  fontFamily: '',
  lineHeight: 1.55,
  tabSize: 2,
  insertSpaces: true,
  wordWrap: false,
  autosave: 'idle',
  autosaveDelay: 1500,
  autosaveBuffer: true,
  localOpsUrl: 'http://127.0.0.1:23001',
  localOpsToken: '',
  restoreSession: true,
  showHidden: true,
  sidebarOpen: true,
  sidebarWidth: 260,
  splitPercent: 50,
  previewOpen: false,
  largeFileLimit: 5 * 1024 * 1024,
  formatLimit: 2 * 1024 * 1024,
  ignores: [
    '**/node_modules',
    '**/.git',
    '**/.svn',
    '**/.hg',
    '**/dist',
    '**/build',
    '**/.next',
    '**/.cache',
    '**/coverage',
    '**/.DS_Store',
  ],
  search: {
    caseSensitive: false,
    wholeWord: false,
    regex: false,
    include: '',
    exclude: '',
    maxFileSize: 2 * 1024 * 1024,
    maxResults: 2000,
  },
  prettier: {
    printWidth: 100,
    semi: true,
    singleQuote: false,
    trailingComma: 'all',
    bracketSpacing: true,
    arrowParens: 'always',
  },
}

export function mergePrefs(base, patch) {
  const merged = { ...base, ...patch }
  for (const key of Object.keys(base)) {
    if (base[key] && typeof base[key] === 'object' && !Array.isArray(base[key])) {
      merged[key] = { ...base[key], ...(patch?.[key] ?? {}) }
    }
  }
  return merged
}

export function createPrefs(area = globalThis.chrome?.storage?.local, fallback = globalThis.localStorage) {
  const KEY = 'prefs'
  return {
    async load() {
      try {
        if (area?.get) {
          const result = await area.get(KEY)
          return mergePrefs(DEFAULT_PREFS, result?.[KEY] ?? {})
        }
        if (fallback) {
          const raw = fallback.getItem(KEY)
          return mergePrefs(DEFAULT_PREFS, raw ? JSON.parse(raw) : {})
        }
      } catch (error) {
        console.warn('notatnik: preferences could not be read', error)
      }
      return { ...DEFAULT_PREFS }
    },
    async save(prefs) {
      try {
        if (area?.set) return await area.set({ [KEY]: prefs })
        fallback?.setItem(KEY, JSON.stringify(prefs))
      } catch (error) {
        console.warn('notatnik: preferences could not be written', error)
      }
    },
  }
}
