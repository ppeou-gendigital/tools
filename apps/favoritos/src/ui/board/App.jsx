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
import { POPUP_UNIT } from './engine.js'
import { Head } from './Head.jsx'
import { Icon } from './icons.jsx'
import { SelectionBar } from './SelectionBar.jsx'
import { Settings } from './Settings.jsx'
import { TagSheet } from './TagSheet.jsx'
import { isTheme, resolveTheme } from './theme.js'

const EMPTY = { lanes: [], counts: { links: 0, tags: 0 }, revision: 0 }
const EMPTY_SETTINGS = { types: [], tags: [], archived: [] }
const EMPTY_RECORDS = { types: [], tags: [], bookmarks: [] }

export function App({ api, prefs, launch }) {
  const [status, setStatus] = useState('loading')
  const [error, setError] = useState(null)
  const [data, setData] = useState(EMPTY)
  const [settings, setSettings] = useState(EMPTY_SETTINGS)
  const [records, setRecords] = useState(EMPTY_RECORDS)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [selecting, setSelecting] = useState(false)
  const [selected, setSelected] = useState(() => new Set())
  const [sheetOpen, setSheetOpen] = useState(false)
  const [filter, setFilter] = useState('all')
  const [theme, setTheme] = useState('system')
  const [refreshing, setRefreshing] = useState(false)
  const loadToken = useRef(0)

  // The action popup is its own board: docs/metro.md pins its unit at 80 so a
  // tile is the size it is on the home board. A tab keeps the auto unit.
  const popup = document.documentElement.dataset.surface === 'popup'

  const load = useCallback(
    async ({ announce = false } = {}) => {
      const token = ++loadToken.current
      if (announce) setRefreshing(true)

      try {
        const doc = await api.document.toDocument()
        if (token !== loadToken.current) return
        const next = {
          types: Object.values(doc.types),
          tags: Object.values(doc.tags),
          bookmarks: Object.values(doc.bookmarks),
        }
        const { lanes, counts } = lanesFrom(next)
        setData({ lanes, counts, revision: doc.revision })
        setRecords(next)
        setSettings(settingsFrom(next))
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
  // A bulk tag write fires one event per link, so they are coalesced into one
  // read; the board flickering through ten revisions helps nobody.
  useEffect(() => {
    let timer = 0
    const unsubscribe = api.onChange(() => {
      clearTimeout(timer)
      timer = setTimeout(() => void load(), 60)
    })
    return () => {
      clearTimeout(timer)
      unsubscribe()
    }
  }, [api, load])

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

  // "System" is a question asked of the OS and "sunrise / sunset" one asked of
  // the clock; both answers can change while the page is open. The sun is
  // re-asked every minute rather than at one computed boundary: a laptop that
  // was asleep has to catch up, and a minute of wrong theme is not a bug.
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
    const apply = () => {
      document.documentElement.dataset.theme = resolveTheme(theme, media.matches, { timeZone })
    }

    apply()
    if (theme === 'system') {
      media.addEventListener('change', apply)
      return () => media.removeEventListener('change', apply)
    }
    if (theme !== 'sun') return undefined

    const timer = setInterval(apply, 60_000)
    const onVisible = () => {
      if (!document.hidden) apply()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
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

  // Every link currently on screen, once, however many groups hold it.
  const visibleIds = useMemo(() => {
    const ids = new Set()
    for (const lane of visible) {
      for (const group of lane.items) {
        for (const tile of group.tiles) ids.add(tile.ref)
      }
    }
    return [...ids]
  }, [visible])

  const selectedIds = useMemo(() => [...selected], [selected])

  // Leaving the mode drops the selection and the sheet with it; entering starts
  // from an empty selection, never a stale one.
  const toggleSelecting = useCallback(() => {
    setSelecting((on) => !on)
    setSelected(new Set())
    setSheetOpen(false)
  }, [])

  const toggleTile = useCallback((tile) => {
    setSelected((current) => {
      const next = new Set(current)
      if (next.has(tile.ref)) next.delete(tile.ref)
      else next.add(tile.ref)
      return next
    })
  }, [])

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
        selecting={selecting}
        onSelectMode={toggleSelecting}
        theme={theme}
        refreshing={refreshing}
      />

      <Board
        lanes={visible}
        onOpen={openTile}
        selecting={selecting}
        selected={selected}
        onSelect={toggleTile}
        unitMode={popup ? 'manual' : 'auto'}
        unit={popup ? POPUP_UNIT : undefined}
      >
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

        {!selecting && (
          <footer className="board-foot">
            <span className="board-foot-note">
              {data.counts.links} {data.counts.links === 1 ? 'link' : 'links'} · {data.counts.tags}{' '}
              {data.counts.tags === 1 ? 'tag' : 'tags'}
            </span>
            <a className="board-foot-link" href="board.html" target="_blank" rel="noreferrer">
              Open full page
              <Icon name="external" size={14} />
            </a>
          </footer>
        )}
      </Board>

      {selecting && (
        <SelectionBar
          count={selected.size}
          total={visibleIds.length}
          onAll={() => setSelected(new Set(visibleIds))}
          onClear={() => setSelected(new Set())}
          onTag={() => setSheetOpen(true)}
          onDone={toggleSelecting}
        />
      )}

      {sheetOpen && (
        <TagSheet
          api={api}
          types={records.types}
          tags={records.tags}
          bookmarks={records.bookmarks}
          selectedIds={selectedIds}
          onClose={() => setSheetOpen(false)}
          onChanged={load}
        />
      )}
    </div>
  )
}
