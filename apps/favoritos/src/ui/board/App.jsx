// The board page: read the document once, derive the lanes, keep them fresh.
//
// Freshness is deliberately small in this slice: reload on focus/visibility
// (the usual reason the store changed is the right-click save in another tab),
// reload after a local mutation, and a refresh button. No broadcast channel, no
// polling.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { lanesFrom } from './model.js'
import { settingsFrom } from './settings.js'
import { Board } from './Board.jsx'
import { Head } from './Head.jsx'
import { Settings } from './Settings.jsx'
import { isTheme, resolveTheme } from './theme.js'

const EMPTY = { lanes: [], counts: { links: 0, tags: 0 }, revision: 0 }
const EMPTY_SETTINGS = { types: [], tags: [], archived: [] }

export function App({ api, prefs, launch }) {
  const [status, setStatus] = useState('loading')
  const [error, setError] = useState(null)
  const [data, setData] = useState(EMPTY)
  const [settings, setSettings] = useState(EMPTY_SETTINGS)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [filter, setFilter] = useState('all')
  const [theme, setTheme] = useState('system')
  const [refreshing, setRefreshing] = useState(false)
  const loadToken = useRef(0)

  const load = useCallback(
    async ({ announce = false } = {}) => {
      const token = ++loadToken.current
      if (announce) setRefreshing(true)

      try {
        const doc = await api.document.toDocument()
        if (token !== loadToken.current) return
        const { lanes, counts } = lanesFrom({
          types: Object.values(doc.types),
          tags: Object.values(doc.tags),
          bookmarks: Object.values(doc.bookmarks),
        })
        setData({ lanes, counts, revision: doc.revision })
        setSettings(
          settingsFrom({
            types: Object.values(doc.types),
            tags: Object.values(doc.tags),
            bookmarks: Object.values(doc.bookmarks),
          }),
        )
        setError(null)
        setStatus('ready')
      } catch (cause) {
        if (token !== loadToken.current) return
        setError(cause)
        setStatus('error')
      } finally {
        if (token === loadToken.current && announce) setRefreshing(false)
      }
    },
    [api],
  )

  useEffect(() => {
    void load()
  }, [load])

  // A save from the worker, a tag edit from another board tab: same store.
  useEffect(() => api.onChange(() => void load()), [api, load])

  useEffect(() => {
    const reload = () => {
      if (!document.hidden) void load()
    }
    window.addEventListener('focus', reload)
    document.addEventListener('visibilitychange', reload)
    return () => {
      window.removeEventListener('focus', reload)
      document.removeEventListener('visibilitychange', reload)
    }
  }, [load])

  // Theme: one key in prefs, system by default.
  useEffect(() => {
    let alive = true
    void prefs.get('theme').then((value) => {
      if (alive && isTheme(value)) setTheme(value)
    })
    return () => {
      alive = false
    }
  }, [prefs])

  // "System" is not a colour, it is a question asked of the OS, and the answer
  // can change while the page is open.
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      document.documentElement.dataset.theme = resolveTheme(theme, media.matches)
    }

    apply()
    if (theme !== 'system') return undefined
    media.addEventListener('change', apply)
    return () => media.removeEventListener('change', apply)
  }, [theme])

  const chooseTheme = useCallback(
    (next) => {
      if (!isTheme(next)) return
      setTheme(next)
      void prefs.set('theme', next)
    },
    [prefs],
  )

  const types = useMemo(
    () =>
      data.lanes
        .filter((lane) => lane.typeKey)
        .map((lane) => ({ key: lane.typeKey, name: lane.name })),
    [data.lanes],
  )

  useEffect(() => {
    if (filter !== 'all' && !types.some((type) => type.key === filter)) setFilter('all')
  }, [filter, types])

  const visible = useMemo(
    () => (filter === 'all' ? data.lanes : data.lanes.filter((lane) => lane.typeKey === filter)),
    [data.lanes, filter],
  )

  const openTile = useCallback(
    async (tile) => {
      try {
        await api.bookmarks.open(tile.ref)
      } catch {
        // The open count is a statistic; a link that cannot be counted still opens.
      }
      await launch(tile.url)
    },
    [api, launch],
  )

  const state = status === 'error' ? 'stuck' : status === 'ready' && data.counts.links > 0 ? 'up' : 'down'

  if (settingsOpen) {
    return (
      <Settings
        api={api}
        status={status}
        types={settings.types}
        tags={settings.tags}
        archived={settings.archived}
        onBack={() => setSettingsOpen(false)}
        onChanged={load}
      />
    )
  }

  return (
    <div className="page">
      <Head
        counts={data.counts}
        revision={data.revision}
        state={state}
        types={types}
        filter={filter}
        onFilter={setFilter}
        onRefresh={() => void load({ announce: true })}
        onTheme={chooseTheme}
        onSettings={() => setSettingsOpen(true)}
        theme={theme}
        refreshing={refreshing}
      />

      <Board lanes={visible} onOpen={openTile}>
        {status === 'loading' && (
          <div className="board-note">
            <p>Loading your links…</p>
          </div>
        )}

        {status === 'error' && (
          <div className="board-note" role="alert">
            <strong>The board could not read its database.</strong>
            <p>{String(error?.message ?? error ?? 'Unknown storage error')}</p>
            <button type="button" className="note-action" onClick={() => void load({ announce: true })}>
              Try again
            </button>
          </div>
        )}

        {status === 'ready' && data.counts.links === 0 && (
          <div className="board-note">
            <strong>Nothing saved yet.</strong>
            <p>
              Right-click any page or link → <code>Favoritos</code> →{' '}
              <code>Add page to Favoritos</code>. It lands here, in the Inbox, until you tag it.
            </p>
            <button type="button" className="note-action" onClick={() => void load({ announce: true })}>
              Refresh
            </button>
          </div>
        )}
      </Board>
    </div>
  )
}
