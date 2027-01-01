// The board page: read the document once, derive the groups, keep them fresh.
//
// A lane is a layout column, a group is a type, and a tile is a tag. Clicking a
// tag opens its table, which is where links are opened, searched, sorted and
// tagged in bulk.
//
// Freshness is deliberately small in this slice: reload on focus/visibility
// (the usual reason the store changed is the right-click save in another tab),
// reload after a local mutation, and a refresh button. No broadcast channel, no
// polling.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { groupsFrom, laneCountFor, lanesFor } from './model.js'
import { settingsFrom } from './settings.js'
import { AllLinks } from './AllLinks.jsx'
import { AddLink, looksLikeUrl, urlFromText } from './AddLink.jsx'
import { Board } from './Board.jsx'
import { POPUP_UNIT } from './engine.js'
import { Head } from './Head.jsx'
import { Icon } from './icons.jsx'
import { Settings } from './Settings.jsx'
import { useServerSync } from './useServerSync.js'
import { TabSave } from './TabSave.jsx'
import { TagLinks } from './TagLinks.jsx'
import { savedBookmarkFor } from './tabSave.js'
import { isTheme, resolveTheme } from './theme.js'
import {
  DEFAULT_JUMP_CONFIG,
  JIRA_MODE,
  normalizeJumpConfig,
  normalizeJumpMode,
  normalizeRecentRepo,
  rememberJump,
  repoOfMode,
  sanitizeRecent,
} from './jump.js'
import { clampScroll, normalizePinConfig, togglePin } from './pins.js'
import { activeTab } from '../../platform/active-tab.js'

const EMPTY = { groups: [], counts: { links: 0, tags: 0 }, revision: 0 }
const EMPTY_SETTINGS = { types: [], tags: [], archived: [] }
const EMPTY_RECORDS = { types: [], tags: [], bookmarks: [] }
const VIEWS = ['links', 'types']

function viewFromUrl() {
  return new URLSearchParams(window.location.search).get('view') === 'types' ? 'types' : 'links'
}

// `?add=` and `?title=` come from a share target or a search shortcut;
// `?text=` is free-form share text, so the URL is taken out of it.
function addSeedFromUrl() {
  const params = new URLSearchParams(window.location.search)
  const direct = params.get('add')?.trim() ?? ''
  const url = looksLikeUrl(direct) ? direct : urlFromText(params.get('text') ?? '')
  if (!url) return null
  return { url, title: params.get('title')?.trim() ?? '' }
}

// The popup's foot outlives whichever view is open: the counts and the link to
// the full page stay put while the board and the list take turns above it.
function Foot({ counts, view }) {
  const href = view === 'types' ? 'board.html?view=types' : 'board.html'
  return (
    <footer className="board-foot">
      <span className="board-foot-note">
        {counts.links} {counts.links === 1 ? 'link' : 'links'} · {counts.tags}{' '}
        {counts.tags === 1 ? 'tag' : 'tags'}
      </span>
      <a className="board-foot-link" href={href} target="_blank" rel="noreferrer">
        Open full page
        <Icon name="external" size={14} />
      </a>
    </footer>
  )
}

export function App({ api, prefs, launch }) {
  const [status, setStatus] = useState('loading')
  const [error, setError] = useState(null)
  const [data, setData] = useState(EMPTY)
  const [settings, setSettings] = useState(EMPTY_SETTINGS)
  const [records, setRecords] = useState(EMPTY_RECORDS)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [addOpen, setAddOpen] = useState(() => Boolean(addSeedFromUrl()))
  const [localOpsToken, setLocalOpsToken] = useState('')
  const queryParams = useMemo(() => new URLSearchParams(window.location.search), [])
  const addSeed = useMemo(() => addSeedFromUrl(), [])
  const initialQuery = queryParams.get('q') ?? ''
  const [settingsLane, setSettingsLane] = useState(null)
  const [openRef, setOpenRef] = useState(null)
  const [view, setView] = useState(viewFromUrl)
  const [filter, setFilter] = useState('all')
  const [theme, setTheme] = useState('system')
  const [jump, setJump] = useState(() => ({
    config: normalizeJumpConfig(DEFAULT_JUMP_CONFIG),
    mode: JIRA_MODE,
    lastRepo: null,
    recent: [],
  }))
  const [jumpFocus, setJumpFocus] = useState(0)
  const [pins, setPins] = useState(() => normalizePinConfig(null))
  const [pinScroll, setPinScroll] = useState(0)
  const [refreshing, setRefreshing] = useState(false)
  const [viewportWidth, setViewportWidth] = useState(() => window.innerWidth)
  const [tab, setTab] = useState(null)
  const [tabRead, setTabRead] = useState(false)
  const [tabBusy, setTabBusy] = useState(false)
  const [tabError, setTabError] = useState(null)
  const loadToken = useRef(0)

  // The action popup is its own board: docs/metro.md pins its unit at 80 so a
  // tile is the size it is on the home board. A tab keeps the auto unit.
  const popup = document.documentElement.dataset.surface === 'popup'

  // Only the popup stands in front of another page. A full tab is the board
  // itself, so "this tab" would mean the board; the dev server has no tabs API
  // at all, which is why the bar tests its presence instead of the surface
  // alone.
  const tabsReadable =
    popup && typeof globalThis.chrome?.tabs?.query === 'function'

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
        const { groups, counts } = groupsFrom(next)
        setData({ groups, counts, revision: doc.revision })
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

  // Both browser profiles share the local-ops copy: this pulls it in, merges
  // and writes back whatever the server does not have yet. A merge lands as an
  // ordinary store write, so the onChange subscription above reloads the board.
  const sync = useServerSync({
    api,
    revision: status === 'ready' ? data.revision : null,
    token: localOpsToken,
  })

  // The tab behind the popup does not change while the popup is open: Chrome
  // closes it when the user switches tabs. One read is enough.
  useEffect(() => {
    if (!tabsReadable) return undefined
    let alive = true
    void activeTab().then((next) => {
      if (!alive) return
      setTab(next)
      setTabRead(true)
    })
    return () => {
      alive = false
    }
  }, [tabsReadable])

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

  // The lane split asks the viewport for its coverage tier, so a resized tab
  // re-lanes instead of waiting for the next store read.
  useEffect(() => {
    const onResize = () => setViewportWidth(window.innerWidth)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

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

  // The local-ops token: the extension is trusted by origin, a web page is not.
  // Empty until it is pasted in Settings, and the sync retries once it changes.
  useEffect(() => {
    let alive = true
    void prefs.get('localOpsToken').then((value) => {
      if (alive && typeof value === 'string') setLocalOpsToken(value)
    })
    return () => {
      alive = false
    }
  }, [prefs])

  const rememberToken = useCallback(
    (value) => {
      const next = String(value ?? '').trim()
      setLocalOpsToken(next)
      void prefs.set('localOpsToken', next)
    },
    [prefs],
  )

  // The jump bar's small config: Jira site and project, org and repos, the
  // chip's mode, and the last few targets. Same prefs object as the theme, so
  // there is one place settings live. Settings writes the config; closing the
  // page re-reads it.
  const loadJump = useCallback(async () => {
    const [rawConfig, rawMode, rawLastRepo, rawRecent] = await Promise.all([
      prefs.get('jumpConfig'),
      prefs.get('jumpMode'),
      prefs.get('jumpLastRepo'),
      prefs.get('jumpRecent'),
    ])
    const config = normalizeJumpConfig(rawConfig)
    setJump({
      config,
      mode: normalizeJumpMode(rawMode, config),
      lastRepo: normalizeRecentRepo(rawLastRepo, config),
      recent: sanitizeRecent(rawRecent),
    })
  }, [prefs])

  useEffect(() => {
    if (!settingsOpen) void loadJump()
  }, [loadJump, settingsOpen])

  // The Frequent rail: grouping and pins are per browser, like the jump
  // settings; the bookmarks they point at keep syncing through the store.
  const loadPins = useCallback(async () => {
    const [rawPins, rawScroll] = await Promise.all([
      prefs.get('pinConfig'),
      prefs.get('pinScroll'),
    ])
    setPins(normalizePinConfig(rawPins))
    setPinScroll(clampScroll(rawScroll, 1_000_000))
  }, [prefs])

  useEffect(() => {
    if (!settingsOpen) void loadPins()
  }, [loadPins, settingsOpen])

  // Scrolling is a reading position, not an edit: it is written when the rail
  // settles, so a closed popup reopens where it was left.
  const rememberPinScroll = useCallback(
    (value) => {
      setPinScroll(value)
      void prefs.set('pinScroll', value)
    },
    [prefs],
  )

  const togglePinFor = useCallback(
    (groupId, bookmarkId) => {
      const next = togglePin(pins, groupId, bookmarkId)
      setPins(next)
      void prefs.set('pinConfig', next)
    },
    [pins, prefs],
  )

  const chooseJumpMode = useCallback(
    (next) => {
      const mode = normalizeJumpMode(next, jump.config)
      setJump((current) => ({
        ...current,
        mode,
        lastRepo: repoOfMode(mode) ?? current.lastRepo,
      }))
      void prefs.set('jumpMode', mode)
      const repo = repoOfMode(mode)
      if (repo) void prefs.set('jumpLastRepo', repo)
    },
    [jump.config, prefs],
  )

  // Opening a jump is a visit, not a bookmark: the target goes to the tab, and
  // only its URL and label stay behind in the recent list.
  const openJump = useCallback(
    async (candidate) => {
      const recent = rememberJump(jump.recent, candidate)
      setJump((current) => ({
        ...current,
        recent,
        lastRepo: candidate.repo ?? current.lastRepo,
      }))
      void prefs.set('jumpRecent', recent)
      if (candidate.repo) void prefs.set('jumpLastRepo', candidate.repo)
      await launch(candidate.url)
    },
    [jump.recent, launch, prefs],
  )

  const openSettings = useCallback((lane = null) => {
    setSettingsLane(lane)
    setSettingsOpen(true)
  }, [])

  // ⌘K / Ctrl+K reaches the box from either view; the popup is the same page,
  // so the shortcut works there too.
  useEffect(() => {
    const onKeyDown = (event) => {
      if (!(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey) return
      if (event.key.toLowerCase() !== 'k') return
      if (settingsOpen) return
      event.preventDefault()
      if (view !== 'links') setView('links')
      setJumpFocus((value) => value + 1)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [settingsOpen, view])

  // The view is part of the address so a reload, a bookmarked tab, or the "Open
  // full page" link can land on the same board. The popup has no address bar,
  // but the parameter costs nothing there. Nothing is rewritten when the
  // address already says what the view says, so the popup's own `?popup` is
  // left exactly as Chrome wrote it.
  useEffect(() => {
    document.title = view === 'types' ? 'Favoritos · Types & tags' : 'Favoritos · All links'

    const url = new URL(window.location.href)
    const wanted = view === 'types' ? 'types' : null
    if ((url.searchParams.get('view') ?? null) === wanted) return
    if (wanted) url.searchParams.set('view', wanted)
    else url.searchParams.delete('view')
    window.history.replaceState(null, '', url)
  }, [view])

  useEffect(() => {
    const onPop = () => setView(viewFromUrl())
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  const chooseView = useCallback((next) => {
    if (!VIEWS.includes(next)) return
    setView(next)
    if (next === 'links') setOpenRef(null)
  }, [])

  const types = useMemo(
    () =>
      data.groups
        .filter((group) => group.typeKey)
        .map((group) => ({ key: group.typeKey, name: group.name })),
    [data.groups],
  )

  useEffect(() => {
    if (filter !== 'all' && !types.some((type) => type.key === filter)) setFilter('all')
  }, [filter, types])

  // A type filter keeps only that type's groups, then the remaining groups are
  // split across lanes again. Untagged is not a type, so it is visible on "all".
  const filteredGroups = useMemo(
    () => (filter === 'all' ? data.groups : data.groups.filter((group) => group.typeKey === filter)),
    [data.groups, filter],
  )

  const laneCount = laneCountFor(viewportWidth, filteredGroups.length)
  const lanes = useMemo(
    () => lanesFor(filteredGroups, laneCount),
    [filteredGroups, laneCount],
  )

  const openItem = useMemo(() => {
    if (!openRef) return null
    for (const group of data.groups) {
      const tile = group.tiles.find((candidate) => candidate.ref === openRef)
      if (tile) return { group, tile }
    }
    return null
  }, [data.groups, openRef])

  // Removing the last link from a tag removes its tile; the dialog follows it.
  useEffect(() => {
    if (openRef && !openItem) setOpenRef(null)
  }, [openItem, openRef])

  const openLink = useCallback(
    async (id, url) => {
      try {
        await api.bookmarks.open(id)
      } catch {
        // The open count is a statistic; a link that cannot be counted still opens.
      }
      await launch(url)
    },
    [api, launch],
  )

  const closeLinks = useCallback(() => {
    const ref = openRef
    setOpenRef(null)
    requestAnimationFrame(() => {
      if (!ref) return
      document.querySelector(`.metro-tile[data-tile-ref="${ref}"]`)?.focus()
    })
  }, [openRef])

  const state = status === 'error' ? 'stuck' : status === 'ready' && data.counts.links > 0 ? 'up' : 'down'

  // A saved current tab is a bookmark in the store, not a flag of its own: the
  // bar follows the same list the table shows.
  const savedCurrentTab = useMemo(
    () => (tab ? savedBookmarkFor(records.bookmarks, tab.url) : null),
    [records.bookmarks, tab],
  )

  const saveCurrentTab = useCallback(async () => {
    if (!tab) return
    setTabBusy(true)
    setTabError(null)
    try {
      await api.bookmarks.save({ url: tab.url, title: tab.title })
      await load()
    } catch (cause) {
      setTabError(String(cause?.message ?? cause))
    } finally {
      setTabBusy(false)
    }
  }, [api, load, tab])

  const removeCurrentTab = useCallback(async () => {
    if (!savedCurrentTab) return
    setTabBusy(true)
    setTabError(null)
    try {
      await api.bookmarks.delete(savedCurrentTab.id)
      await load()
    } catch (cause) {
      setTabError(String(cause?.message ?? cause))
    } finally {
      setTabBusy(false)
    }
  }, [api, load, savedCurrentTab])

  if (settingsOpen) {
    return (
      <Settings
        api={api}
        status={status}
        types={settings.types}
        tags={settings.tags}
        archived={settings.archived}
        sync={sync}
        prefs={prefs}
        localOpsToken={localOpsToken}
        onLocalOpsToken={rememberToken}
        bookmarks={records.bookmarks}
        focusLane={settingsLane}
        onJumpChanged={loadJump}
        onPinsChanged={loadPins}
        onBack={() => {
          setSettingsLane(null)
          setSettingsOpen(false)
        }}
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
        onSettings={() => openSettings()}
        onAdd={() => setAddOpen(true)}
        view={view}
        onView={chooseView}
        showFilter={view === 'types'}
        theme={theme}
        refreshing={refreshing}
        tabAction={
          tabsReadable && (tab || !tabRead) ? (
            <TabSave
              tab={tab}
              saved={savedCurrentTab}
              busy={tabBusy}
              error={tabError}
              onSave={saveCurrentTab}
              onRemove={removeCurrentTab}
            />
          ) : null
        }
      />

      {view === 'links' ? (
        <AllLinks
          api={api}
          initialQuery={initialQuery}
          groups={data.groups}
          bookmarks={records.bookmarks}
          types={records.types}
          tags={records.tags}
          status={status}
          error={error}
          counts={data.counts}
          filter={filter}
          onFilter={setFilter}
          onOpen={openLink}
          onRetry={() => void load({ announce: true })}
          onChanged={load}
          jump={jump}
          jumpFocus={jumpFocus}
          jumpAutoFocus={popup}
          onJump={openJump}
          onJumpMode={chooseJumpMode}
          onManageRepos={() => openSettings('jump')}
          pins={pins}
          pinScroll={pinScroll}
          onPinScroll={rememberPinScroll}
          onPinToggle={togglePinFor}
          onManagePins={() => openSettings('pins')}
        />
      ) : (
        <Board
          lanes={lanes}
          onOpen={(tile) => setOpenRef(tile.ref)}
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
                <code>Add page to Favoritos</code>. It lands here, in Untagged, until you tag it.
              </p>
              <button type="button" className="note-action" onClick={() => void load({ announce: true })}>
                Refresh
              </button>
            </div>
          )}
        </Board>
      )}

      <Foot counts={data.counts} view={view} />

      {addOpen && (
        <AddLink
          api={api}
          types={records.types}
          seed={addSeed}
          onSaved={() => {
            void load()
          }}
          onClose={() => {
            setAddOpen(false)
            if (addSeed) window.history.replaceState(null, '', window.location.pathname)
          }}
        />
      )}

      {openItem && (
        <TagLinks
          key={openItem.tile.ref}
          api={api}
          group={openItem.group}
          tile={openItem.tile}
          bookmarks={records.bookmarks}
          types={records.types}
          tags={records.tags}
          onOpen={openLink}
          onChanged={load}
          onClose={closeLinks}
        />
      )}
    </div>
  )
}
