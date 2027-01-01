import { useEffect, useMemo, useRef, useState } from 'react'
import { undo, redo } from '@codemirror/commands'
import { gotoLine, openSearchPanel } from '@codemirror/search'
import { EditorView } from '@codemirror/view'
import { createIndexedDb } from '../../db/indexeddb.js'
import { DEFAULT_PREFS, createPrefs } from '../../platform/prefs.js'
import {
  createFileAtPath,
  deleteAtPath,
  downloadBytes,
  ensureDirectory,
  ensurePermission,
  fsaSupported,
  getHandleByPath,
  handleFromDataTransferItem,
  mimeForName,
  permissionFor,
  pickOpenFiles,
  pickSaveFile,
  pickWorkspaceDirectory,
  readHandleBytes,
  renameAtPath,
  writeHandleBytes,
} from '../../platform/fsa.js'
import { fetchRemoteText, requestOriginPermission } from '../../platform/remote.js'
import { loadFormatConfig } from '../../platform/formatConfig.js'
import { captureTab, listOpenTabs } from '../../platform/tabs.js'
import { DEFAULT_LOCAL_OPS_URL, fetchViaLocalOps } from '../../platform/local-ops.js'
import { listWorkspaceFiles } from '../../platform/search.js'
import { newId } from '../../lib/ids.js'
import { basename, dirname, extname, joinPath } from '../../lib/paths.js'
import { decodeBytes, encodeText, formatBytes, isBinary } from '../../lib/encoding.js'
import { detectEol, normalizeEol } from '../../lib/eol.js'
import {
  FORMAT_LANGUAGE_CHOICES,
  LANGUAGE_CHOICES,
  detectLanguage,
  sampleNameForLanguage,
} from '../../lib/languages.js'
import { isDirty, serializableDoc, sessionSnapshot } from '../../lib/session.js'
import { TRANSFORMS, stats as textStats } from '../../lib/textops.js'
import { prettierOptionsFrom } from '../../lib/prettierOptions.js'
import { MAX_COMPARE_BYTES, MAX_COMPARE_LINES } from '../../lib/multidiff.js'
import { parseHeaderText } from '../../lib/curl.js'
import { fileNameFromUrl } from '../../lib/url.js'
import { compareTabTitle } from '../../lib/compareLabels.js'
import { MAX_URL_COLUMNS, URL_COMPARE_DEFAULTS, normaliseUrlRecord } from '../../lib/urlcompare.js'
import { hasLocation, nextTheme, resolveTheme } from '../../lib/theme.js'
import { nextSunTransition } from '../../lib/sun.js'
import { docPathLabel } from '../../lib/docPath.js'
import { runTool } from './tools/toolsClient.js'

function makeDoc(input) {
  const text = input.text ?? ''
  return {
    id: input.id ?? newId('doc'),
    name: input.name,
    path: input.path ?? '',
    source: input.source ?? { kind: 'untitled' },
    text,
    savedText: input.savedText ?? text,
    eol: input.eol ?? 'lf',
    encoding: input.encoding ?? 'utf-8',
    bom: Boolean(input.bom),
    language: input.language ?? detectLanguage(input.name),
    lastModified: input.lastModified ?? null,
    readOnly: Boolean(input.readOnly),
    openedAt: input.openedAt ?? Date.now(),
  }
}

export function useIde() {
  const db = useMemo(() => createIndexedDb(), [])
  const prefsStore = useMemo(() => createPrefs(), [])

  const [ready, setReady] = useState(false)
  const [docs, setDocs] = useState([])
  const [activeId, setActiveId] = useState(null)
  const [prefs, setPrefs] = useState(DEFAULT_PREFS)
  const [workspaces, setWorkspaces] = useState([])
  const [activeWorkspaceId, setActiveWorkspaceId] = useState(null)
  const [recents, setRecents] = useState([])
  const [cursor, setCursor] = useState(null)
  const [welcomeOpen, setWelcomeOpen] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(DEFAULT_PREFS.sidebarOpen)
  const [sidebarWidth, setSidebarWidth] = useState(DEFAULT_PREFS.sidebarWidth)
  const [splitPercent, setSplitPercent] = useState(DEFAULT_PREFS.splitPercent)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [findOpen, setFindOpen] = useState(false)
  const [refreshToken, setRefreshToken] = useState(0)
  const [comparisons, setComparisons] = useState([])
  const [activeComparisonId, setActiveComparisonId] = useState(null)
  const [pendingCompareId, setPendingCompareId] = useState(null)
  const [palette, setPalette] = useState(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [dialog, setDialog] = useState(null)
  const [toastState, setToastState] = useState(null)
  const [job, setJob] = useState(null)
  const [pendingReveal, setPendingReveal] = useState(null)
  const [savingIds, setSavingIds] = useState(new Set())

  const docsRef = useRef(docs)
  const comparisonsRef = useRef(comparisons)
  const workspacesRef = useRef(workspaces)
  const prefsRef = useRef(prefs)
  const activeIdRef = useRef(activeId)
  const activeWorkspaceIdRef = useRef(activeWorkspaceId)
  const activeComparisonIdRef = useRef(activeComparisonId)
  const handlesRef = useRef(new Map())
  const recentsRef = useRef(recents)
  const editorRef = useRef(null)
  const savingRef = useRef(new Set())
  const suspendedAutosaveRef = useRef(new Set())
  const autosaveTimersRef = useRef(new Map())
  const previousActiveRef = useRef(activeId)
  const wasWelcomeRef = useRef(false)
  const consumeCaptureRef = useRef(false)
  const consumeDevtoolsRef = useRef(false)
  const compareSaveTimersRef = useRef(new Map())

  function getView() {
    if (editorRef.current) return editorRef.current
    const dom = document.querySelector('.cm-host .cm-editor')
    if (!dom) return null
    try {
      const view = EditorView.findFromDOM(dom)
      if (view) editorRef.current = view
      return view
    } catch {
      return null
    }
  }

  docsRef.current = docs
  workspacesRef.current = workspaces
  comparisonsRef.current = comparisons
  prefsRef.current = prefs
  activeIdRef.current = activeId
  recentsRef.current = recents
  activeWorkspaceIdRef.current = activeWorkspaceId
  activeComparisonIdRef.current = activeComparisonId

  const activeDoc = docs.find((doc) => doc.id === activeId) ?? null
  const compare = comparisons.find((entry) => entry.id === activeComparisonId) ?? null
  const activeDocRef = useRef(activeDoc)
  activeDocRef.current = activeDoc
  const activeWorkspace =
    workspaces.find((workspace) => workspace.id === activeWorkspaceId) ?? workspaces[0] ?? null
  const activeWorkspaceRef = useRef(activeWorkspace)
  activeWorkspaceRef.current = activeWorkspace

  function toast(message, tone = 'neutral', options = {}) {
    setToastState({ id: newId('toast'), message, tone, ...options })
  }

  function toastError(error) {
    toast(error?.message ?? String(error), 'error')
  }

  function updatePrefs(patch) {
    setPrefs((current) => {
      const next = { ...current, ...patch }
      prefsRef.current = next
      return next
    })
  }

  function markSaving(id, saving) {
    if (saving) savingRef.current.add(id)
    else savingRef.current.delete(id)
    setSavingIds(new Set(savingRef.current))
  }

  function suspendAutosave(id, message) {
    if (suspendedAutosaveRef.current.has(id)) return
    suspendedAutosaveRef.current.add(id)
    const timer = autosaveTimersRef.current.get(id)
    if (timer) {
      clearTimeout(timer)
      autosaveTimersRef.current.delete(id)
    }
    if (message) toast(message, 'warning')
  }

  function addDocs(nextDocs) {
    const next = [...docsRef.current, ...nextDocs]
    docsRef.current = next
    setDocs(next)
  }

  function patchDoc(id, patch) {
    const next = docsRef.current.map((doc) => (doc.id === id ? { ...doc, ...patch } : doc))
    docsRef.current = next
    setDocs(next)
  }

  function removeDocState(id) {
    const next = docsRef.current.filter((doc) => doc.id !== id)
    docsRef.current = next
    setDocs(next)
  }

  function showDocument(id) {
    setActiveComparisonId(null)
    setWelcomeOpen(false)
    setActiveId(id)
    setCursor(null)
  }

  function addRecent(entry) {
    const key = entry.handleKey
      ? `h:${entry.handleKey}`
      : entry.url
        ? `u:${entry.url}`
        : `p:${entry.workspaceId ?? ''}:${entry.path ?? ''}:${entry.name}`
    const next = [{ ...entry, key, id: entry.id ?? newId('recent'), openedAt: Date.now() }, ...recentsRef.current.filter((item) => item.key !== key)].slice(0, 40)
    recentsRef.current = next
    setRecents(next)
  }

  async function registerHandle(handle) {
    const id = newId('handle')
    handlesRef.current.set(id, handle)
    try {
      await db.put('handles', { id, handle })
    } catch (error) {
      console.warn('notatnik: handle could not be persisted', error)
    }
    return id
  }

  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const [
          storedPrefs,
          storedDocs,
          storedWorkspaces,
          session,
          storedRecents,
          handleRecords,
          storedCompares,
        ] = await Promise.all([
          prefsStore.load(),
          db.all('docs'),
          db.all('workspaces'),
          db.get('session', 'main'),
          db.all('recents'),
          db.all('handles'),
          db.all('compares'),
        ])
        if (cancelled) return

        handlesRef.current = new Map(handleRecords.map((record) => [record.id, record.handle]))

        const restoredWorkspaces = []
        for (const record of storedWorkspaces) {
          const handle = handlesRef.current.get(record.handleKey)
          if (!handle) continue
          const permission = await permissionFor(handle)
          restoredWorkspaces.push({ ...record, handle, needsPermission: permission !== 'granted' })
        }

        let restoredDocs = []
        if (storedPrefs.restoreSession) {
          restoredDocs = storedDocs.map((record) =>
            makeDoc({
              ...record,
              eol: record.eol ?? 'lf',
              encoding: record.encoding ?? 'utf-8',
              text: record.text ?? '',
              savedText: record.savedText ?? record.text ?? '',
            }),
          )
        } else if (storedDocs.length || storedCompares.length) {
          await db.clear('docs')
          await db.clear('compares')
          await db.del('session', 'main')
        }

        if (!restoredDocs.length) {
          restoredDocs = [makeDoc({ name: 'Untitled-1', text: '' })]
        }

        const restoredCompares = storedPrefs.restoreSession
          ? storedCompares.map((entry) => {
              const normalised = normaliseUrlRecord(entry)
              return { ...normalised, key: entry.id, title: compareTitle(normalised) }
            })
          : []
        const storedActive = restoredDocs.find((doc) => doc.id === session?.activeId)
        setPrefs(storedPrefs)
        prefsRef.current = storedPrefs
        setDocs(restoredDocs)
        docsRef.current = restoredDocs
        setActiveId(storedActive?.id ?? restoredDocs[0]?.id ?? null)
        setComparisons(restoredCompares)
        comparisonsRef.current = restoredCompares
        setActiveComparisonId(
          restoredCompares.find((entry) => entry.id === session?.activeComparisonId)?.id ?? null,
        )
        setWorkspaces(restoredWorkspaces)
        setActiveWorkspaceId(
          restoredWorkspaces.find((workspace) => workspace.id === session?.activeWorkspaceId)?.id ??
            restoredWorkspaces[0]?.id ??
            null,
        )
        setRecents(storedRecents.sort((a, b) => (b.openedAt ?? 0) - (a.openedAt ?? 0)))
        recentsRef.current = storedRecents
        setSidebarOpen(storedPrefs.sidebarOpen)
        setSidebarWidth(storedPrefs.sidebarWidth)
        setSplitPercent(storedPrefs.splitPercent)
        setPreviewOpen(Boolean(storedPrefs.previewOpen))
        setReady(true)
      } catch (error) {
        console.error('notatnik: boot failed', error)
        const fallback = makeDoc({ name: 'Untitled-1', text: '' })
        setDocs([fallback])
        docsRef.current = [fallback]
        setActiveId(fallback.id)
        setReady(true)
      }
    })()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!ready) return undefined
    void consumePendingCaptures()
    void consumePendingDevtools()
    const onFocus = () => {
      void consumePendingCaptures()
      void consumePendingDevtools()
    }
    const onMessage = (message) => {
      if (message?.type === 'notatnik:compare-capture') void consumePendingCaptures()
    }
    const onChanged = (changes, area) => {
      if (area !== 'session') return
      if (changes.pendingCompareCaptures) void consumePendingCaptures()
      if (changes.pendingDevtoolsCompare) void consumePendingDevtools()
    }
    window.addEventListener('focus', onFocus)
    globalThis.chrome?.runtime?.onMessage?.addListener(onMessage)
    globalThis.chrome?.storage?.session?.onChanged?.addListener(onChanged)
    return () => {
      window.removeEventListener('focus', onFocus)
      globalThis.chrome?.runtime?.onMessage?.removeListener(onMessage)
      globalThis.chrome?.storage?.session?.onChanged?.removeListener(onChanged)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready])

  useEffect(() => {
    if (!ready) return undefined
    const timer = setTimeout(() => {
      void db.putMany('docs', docs.map(serializableDoc)).catch((error) => console.warn(error))
      void db
        .put('session', {
          key: 'main',
          ...sessionSnapshot({ docs, activeId, workspaces, activeWorkspaceId, comparisons, activeComparisonId }),
        })
        .catch((error) => console.warn(error))
    }, 600)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, docs, activeId, workspaces, activeWorkspaceId, comparisons, activeComparisonId])

  useEffect(() => {
    if (!ready) return undefined
    const timer = setTimeout(() => {
      void db.putMany('compares', comparisons).catch((error) => console.warn(error))
    }, 500)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, comparisons])

  useEffect(() => {
    if (!ready) return undefined
    const timer = setTimeout(() => {
      void db.putMany('recents', recents).catch(() => {})
    }, 400)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, recents])

  useEffect(() => {
    if (!ready) return undefined
    const timer = setTimeout(() => {
      void prefsStore.save(prefs)
    }, 250)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, prefs])

  useEffect(() => {
    if (!ready) return
    const timer = setTimeout(() => {
      void db
        .putMany(
          'workspaces',
          workspaces.map((workspace) => ({
            id: workspace.id,
            name: workspace.name,
            handleKey: workspace.handleKey,
          })),
        )
        .catch(() => {})
    }, 300)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, workspaces])

  useEffect(() => {
    const timers = autosaveTimersRef.current
    if (!ready || prefs.autosave !== 'idle') {
      for (const timer of timers.values()) clearTimeout(timer)
      timers.clear()
      return
    }
    const eligible = new Set()
    for (const doc of docs) {
      if (!isDirty(doc) || doc.source.kind !== 'disk' || doc.readOnly) continue
      if (suspendedAutosaveRef.current.has(doc.id) || savingRef.current.has(doc.id)) continue
      if (!handlesRef.current.get(doc.source.handleKey)) continue
      eligible.add(doc.id)
      const running = timers.get(doc.id)
      if (running) clearTimeout(running)
      const timer = setTimeout(() => {
        timers.delete(doc.id)
        void saveDoc(doc.id, { silent: true, auto: true })
      }, Math.max(500, Number(prefs.autosaveDelay) || 1500))
      timers.set(doc.id, timer)
    }
    for (const [id, timer] of timers) {
      if (!eligible.has(id)) {
        clearTimeout(timer)
        timers.delete(id)
      }
    }
  }, [ready, docs, prefs.autosave, prefs.autosaveDelay])

  useEffect(() => {
    if (!ready || prefs.autosave !== 'blur') return undefined
    const flush = () => {
      for (const doc of docsRef.current) {
        if (isDirty(doc) && doc.source.kind === 'disk' && !doc.readOnly) {
          void saveDoc(doc.id, { silent: true, auto: true })
        }
      }
    }
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flush()
    }
    window.addEventListener('blur', flush)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.removeEventListener('blur', flush)
      document.removeEventListener('visibilitychange', onVisibility)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, prefs.autosave])

  useEffect(() => {
    const previous = previousActiveRef.current
    previousActiveRef.current = activeId
    if (!ready || prefs.autosave !== 'blur' || !previous || previous === activeId) return
    const doc = docsRef.current.find((entry) => entry.id === previous)
    if (doc && isDirty(doc) && doc.source.kind === 'disk' && !doc.readOnly) {
      void saveDoc(previous, { silent: true, auto: true })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId, ready, prefs.autosave])

  useEffect(
    () => () => {
      for (const timer of autosaveTimersRef.current.values()) clearTimeout(timer)
      autosaveTimersRef.current.clear()
      for (const timer of compareSaveTimersRef.current.values()) clearTimeout(timer)
      compareSaveTimersRef.current.clear()
    },
    [],
  )

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    let timer = null

    const apply = () => {
      const location = prefsRef.current.sunriseLocation ?? prefs.sunriseLocation
      const resolved = resolveTheme({
        pref: prefs.theme,
        systemDark: media.matches,
        now: new Date(),
        location,
      })
      document.documentElement.dataset.theme = resolved
      try {
        // Pre-paint cache for main.jsx, so a reload does not flash the other theme.
        window.localStorage.setItem('notatnik:theme', resolved)
      } catch {
        // Storage can be unavailable; the theme still applies.
      }

      if (timer) clearTimeout(timer)
      timer = null
      if (prefs.theme === 'sunrise' && hasLocation(location)) {
        const next = nextSunTransition({ now: new Date(), lat: location.lat, lon: location.lon })
        if (next) {
          const delay = Math.min(Math.max(1000, next.getTime() - Date.now()), 60 * 60 * 1000)
          timer = setTimeout(apply, delay)
        }
      }
    }

    apply()
    const onChange = () => apply()
    media.addEventListener('change', onChange)
    document.addEventListener('visibilitychange', onChange)
    window.addEventListener('focus', onChange)
    return () => {
      if (timer) clearTimeout(timer)
      media.removeEventListener('change', onChange)
      document.removeEventListener('visibilitychange', onChange)
      window.removeEventListener('focus', onChange)
    }
  }, [prefs.theme, prefs.sunriseLocation?.lat, prefs.sunriseLocation?.lon])

  useEffect(() => {
    const root = document.documentElement
    root.style.setProperty('--ed-font-size', `${prefs.fontSize}px`)
    root.style.setProperty('--ed-line-height', String(prefs.lineHeight))
    if (prefs.fontFamily?.trim()) root.style.setProperty('--font-mono', prefs.fontFamily)
    else root.style.removeProperty('--font-mono')
  }, [prefs.fontSize, prefs.fontLineHeight, prefs.lineHeight, prefs.fontFamily])

  useEffect(() => {
    if (!ready) return undefined
    // The dev server reloads on every edit; a prompt there is noise. The
    // extension and the installed web build both warn when buffers would be
    // lost.
    if (import.meta.env.DEV && !globalThis.chrome?.runtime?.id) return undefined
    const onBeforeUnload = (event) => {
      if (!docsRef.current.some(isDirty)) return undefined
      event.preventDefault()
      event.returnValue = ''
      return ''
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [ready])

  // The web build dispatches these from the service worker registration. A new
  // version is applied by itself: flush everything to IndexedDB first, so a
  // reload cannot lose the last keystrokes that were still in a debounce.
  useEffect(() => {
    let applying = false

    const flushState = async () => {
      const currentDocs = docsRef.current
      const currentComparisons = comparisonsRef.current
      const writes = [
        db.putMany('docs', currentDocs.map(serializableDoc)).catch(() => {}),
        db.putMany('compares', currentComparisons).catch(() => {}),
        db
          .put('session', {
            key: 'main',
            ...sessionSnapshot({
              docs: currentDocs,
              activeId: activeIdRef.current,
              workspaces: workspacesRef.current,
              activeWorkspaceId: activeWorkspaceIdRef.current,
              comparisons: currentComparisons,
              activeComparisonId: activeComparisonIdRef.current,
            }),
          })
          .catch(() => {}),
        prefsStore.save(prefsRef.current).catch(() => {}),
      ]
      await Promise.all(writes)
    }

    const onUpdateReady = (event) => {
      if (applying) return
      applying = true
      toast('Updating to the new version…', 'info', { duration: 6000 })
      void flushState()
        .catch(() => {})
        .then(() => {
          const apply = event.detail?.apply
          if (typeof apply === 'function') apply()
          else window.location.reload()
        })
    }
    const onOfflineReady = () => toast('Ready to work offline', 'success')
    window.addEventListener('notatnik:update-ready', onUpdateReady)
    window.addEventListener('notatnik:offline-ready', onOfflineReady)
    return () => {
      window.removeEventListener('notatnik:update-ready', onUpdateReady)
      window.removeEventListener('notatnik:offline-ready', onOfflineReady)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Ask before leaving when the active buffer has unsaved work.
  useEffect(() => {
    if (!activeDoc) return
    if (activeDoc.text.length > prefsRef.current.largeFileLimit && !activeDoc.readOnly) {
      toast(`${activeDoc.name} is large (${formatBytes(new Blob([activeDoc.text]).size)}); formatting and diff are limited`, 'warning')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeDoc?.id])

  async function openHandle(handle, meta = {}) {
    if (!handle || handle.kind !== 'file') return null
    for (const doc of docsRef.current) {
      if (doc.source.kind !== 'disk' || !doc.source.handleKey) continue
      const known = handlesRef.current.get(doc.source.handleKey)
      if (!known) continue
      try {
        if (await known.isSameEntry(handle)) {
          showDocument(doc.id)
          return doc.id
        }
      } catch {
        // Handles from different stores cannot always be compared; fall through.
      }
    }

    setJob({ label: `Reading ${meta.name ?? handle.name}…` })
    try {
      const allowed = await ensurePermission(handle, 'readwrite')
      if (!allowed) throw new Error('Access to that file was not granted')
      const { bytes, file } = await readHandleBytes(handle)
      const decoded = decodeBytes(bytes)
      if (isBinary(bytes) && !decoded.encoding.startsWith('utf-16')) {
        throw new Error(`${handle.name} looks like a binary file, not text`)
      }
      const rawEol = detectEol(decoded.text)
      const text = normalizeEol(decoded.text, 'lf')
      const handleKey = await registerHandle(handle)
      const doc = makeDoc({
        name: meta.name ?? handle.name,
        path: meta.path ?? '',
        text,
        source: {
          kind: 'disk',
          handleKey,
          workspaceId: meta.workspace?.id ?? null,
        },
        eol: rawEol.eol,
        encoding: decoded.encoding,
        bom: decoded.bom,
        lastModified: file.lastModified,
      })
      addDocs([doc])
      showDocument(doc.id)
      addRecent({
        name: doc.name,
        path: doc.path,
        kind: 'disk',
        handleKey,
        workspaceId: doc.source.workspaceId,
      })
      if (decoded.encoding !== 'utf-8') {
        toast(`Opened ${doc.name} as ${decoded.encoding}`, 'info')
      }
      if (rawEol.mixed) toast(`${doc.name} has mixed line endings; buffer normalised to ${rawEol.eol.toUpperCase()}`, 'warning')
      return doc.id
    } catch (error) {
      toastError(error)
      return null
    } finally {
      setJob(null)
    }
  }

  async function openDroppedFile(file) {
    const text = await file.text()
    const doc = makeDoc({
      name: file.name,
      text: normalizeEol(text, 'lf'),
      source: { kind: 'untitled' },
      eol: detectEol(text).eol,
    })
    addDocs([doc])
    showDocument(doc.id)
    addRecent({ name: file.name, path: '', kind: 'dropped' })
    return doc.id
  }

  function fallbackOpenFiles() {
    const input = document.createElement('input')
    input.type = 'file'
    input.multiple = true
    input.style.display = 'none'
    input.addEventListener('change', async () => {
      const files = [...(input.files ?? [])]
      input.remove()
      for (const file of files) {
        try {
          await openDroppedFile(file)
        } catch (error) {
          toastError(error)
        }
      }
      if (files.length) {
        toast(`Imported ${files.length} file${files.length === 1 ? '' : 's'}; use Save As to write them back`, 'info')
      }
    })
    document.body.append(input)
    input.click()
  }

  async function openFiles() {
    try {
      if (!fsaSupported()) {
        fallbackOpenFiles()
        return
      }
      const handles = await pickOpenFiles()
      for (const handle of handles) await openHandle(handle)
    } catch (error) {
      if (error.name === 'AbortError') return
      if (['SecurityError', 'NotAllowedError', 'TypeError'].includes(error.name)) {
        toast('The system file picker is unavailable here; using the import dialog instead', 'warning')
        fallbackOpenFiles()
        return
      }
      toastError(error)
    }
  }

  async function addWorkspaceFromHandle(handle) {
    const allowed = await ensurePermission(handle)
    if (!allowed) throw new Error(`Access to ${handle.name} was not granted`)
    const handleKey = await registerHandle(handle)
    const workspace = { id: newId('ws'), name: handle.name, handleKey, handle, needsPermission: false }
    setWorkspaces((current) => [...current, workspace])
    setActiveWorkspaceId(workspace.id)
    setSidebarOpen(true)
    setFindOpen(false)
    setRefreshToken((value) => value + 1)
    return workspace
  }

  async function openFolder() {
    try {
      const handle = await pickWorkspaceDirectory()
      await addWorkspaceFromHandle(handle)
      toast(`Opened ${handle.name}`, 'success')
    } catch (error) {
      if (error.name !== 'AbortError') toastError(error)
    }
  }

  async function openDroppedItems(dataTransfer) {
    const items = [...(dataTransfer?.items ?? [])].filter((item) => item.kind === 'file')
    let opened = 0
    for (const item of items) {
      const handle = await handleFromDataTransferItem(item)
      if (handle?.kind === 'directory') {
        try {
          await addWorkspaceFromHandle(handle)
          toast(`Opened folder ${handle.name}`, 'success')
        } catch (error) {
          toastError(error)
        }
        continue
      }
      if (handle?.kind === 'file') {
        if (await openHandle(handle)) opened += 1
        continue
      }
      const file = item.getAsFile?.()
      if (!file) continue
      try {
        await openDroppedFile(file)
        opened += 1
      } catch (error) {
        toastError(error)
      }
    }
    if (!opened && !items.length) toast('Drop a file or a folder here', 'info')
  }

  async function reconnectWorkspace(workspace) {
    const allowed = await ensurePermission(workspace.handle)
    setWorkspaces((current) =>
      current.map((entry) => (entry.id === workspace.id ? { ...entry, needsPermission: !allowed } : entry)),
    )
    toast(allowed ? `Access restored for ${workspace.name}` : 'Access was not granted', allowed ? 'success' : 'warning')
  }

  function closeWorkspace(workspaceId) {
    setWorkspaces((current) => current.filter((workspace) => workspace.id !== workspaceId))
    if (activeWorkspaceId === workspaceId) setActiveWorkspaceId(null)
    void db.del('workspaces', workspaceId)
    toast('Workspace removed from the sidebar', 'info')
  }

  const MAX_COMPARE_TABS = 6

  function compareTitle(spec) {
    return compareTabTitle(spec)
  }

  function setCompare(spec) {
    if (!spec) {
      setActiveComparisonId(null)
      return
    }
    const id = spec.id ?? spec.key ?? newId('cmp')
    const existing = comparisonsRef.current.some((entry) => entry.id === id)
    if (!existing && comparisonsRef.current.length >= MAX_COMPARE_TABS) {
      toast(`Close a Compare tab first (limit ${MAX_COMPARE_TABS})`, 'warning')
      return
    }
    const session = normaliseUrlRecord({
      ...spec,
      id,
      key: id,
      title: spec.title ?? compareTitle(normaliseUrlRecord(spec)),
      createdAt: spec.createdAt ?? Date.now(),
    })
    setComparisons((current) => {
      const next = current.some((entry) => entry.id === id)
        ? current.map((entry) => (entry.id === id ? session : entry))
        : [...current, session]
      comparisonsRef.current = next
      return next
    })
    setWelcomeOpen(false)
    setActiveComparisonId(id)
  }

  function activateComparison(id) {
    if (!comparisonsRef.current.some((entry) => entry.id === id)) return
    setActiveComparisonId(id)
    setWelcomeOpen(false)
  }

  function closeComparison(id = activeComparisonId) {
    if (!id) return
    const next = comparisonsRef.current.filter((entry) => entry.id !== id)
    comparisonsRef.current = next
    setComparisons(next)
    if (activeComparisonId === id) setActiveComparisonId(null)
    void db.del('compares', id).catch(() => {})
  }

  function showWelcome() {
    setCompare(null)
    setWelcomeOpen(true)
    getView()?.contentDOM.blur()
  }

  function hideWelcome() {
    setWelcomeOpen(false)
  }

  function newDoc() {
    setWelcomeOpen(false)
    const count = docsRef.current.filter((doc) => /^Untitled-\d+$/.test(doc.name)).length + 1
    const doc = makeDoc({ name: `Untitled-${count}`, text: '' })
    addDocs([doc])
    showDocument(doc.id)
  }

  async function openUrl(url, { compare: compareMode = false } = {}) {
    setJob({ label: `Fetching ${url}` })
    try {
      const allowed = await requestOriginPermission(url)
      if (!allowed) throw new Error('Access to that address was not granted')
      const remote = await fetchRemoteText(url)
      if (!compareMode && !remote.ok) {
        throw new Error(`${remote.status} ${remote.statusText || ''} for ${url}`.trim())
      }
      const { text, name, finalUrl } = remote
      if (compareMode) {
        const left = activeDocRef.current
          ? {
              title: activeDocRef.current.name,
              text: activeDocRef.current.text,
              docId: activeDocRef.current.id,
              readOnly: activeDocRef.current.readOnly,
            }
          : { title: 'Empty', text: '' }
        setCompare({
          key: newId('cmp'),
          left,
          right: { title: name, text, readOnly: true },
        })
        return
      }
      const doc = makeDoc({ name, path: finalUrl, text, source: { kind: 'url', url: finalUrl }, readOnly: true })
      const existing = docsRef.current.find(
        (entry) => entry.source.kind === 'url' && (entry.source.url === finalUrl || entry.path === finalUrl),
      )
      if (existing) {
        showDocument(existing.id)
        toast(`${name} is already open`, 'info')
        return
      }
      addDocs([doc])
      showDocument(doc.id)
      setCursor(null)
      addRecent({ name, path: finalUrl, kind: 'url', url: finalUrl })
      toast(`Opened ${name}`, 'success')
    } catch (error) {
      toastError(error)
    } finally {
      setJob(null)
    }
  }

  async function openRecent(recent) {
    if (recent.url) {
      await openUrl(recent.url)
      return
    }
    if (recent.handleKey) {
      const handle = handlesRef.current.get(recent.handleKey)
      if (!handle) {
        toast('That file handle is no longer available', 'warning')
        return
      }
      const workspace = workspacesRef.current.find((entry) => entry.id === recent.workspaceId) ?? null
      await openHandle(handle, { workspace, path: recent.path, name: recent.name })
    }
  }

  async function writeDoc(doc, handle, { silent = false } = {}) {
    const text = doc.text
    const bytes = encodeText(normalizeEol(text, doc.eol), doc.encoding, doc.bom)
    await writeHandleBytes(handle, bytes)
    let lastModified = doc.lastModified
    try {
      lastModified = (await handle.getFile()).lastModified
    } catch {
      // lastModified is only a conflict heuristic; the write already succeeded.
    }
    patchDoc(doc.id, { savedText: text, lastModified })
    if (!silent) toast(`Saved ${doc.name}`, 'success', { detail: formatBytes(bytes.length) })
    return true
  }

  async function saveDoc(
    id = activeIdRef.current,
    { saveAs = false, silent = false, auto = false } = {},
  ) {
    const doc = docsRef.current.find((entry) => entry.id === id)
    if (!doc) return false
    if (auto && (doc.source.kind !== 'disk' || doc.readOnly || !doc.source.handleKey)) return false
    if (savingRef.current.has(doc.id)) return false

    if (!saveAs && doc.source.kind === 'disk' && doc.source.handleKey) {
      const handle = handlesRef.current.get(doc.source.handleKey)
      if (handle) {
        markSaving(doc.id, true)
        try {
          const allowed = await ensurePermission(handle)
          if (!allowed) {
            if (auto) {
              suspendAutosave(doc.id, `Autosave paused for ${doc.name}: file access needs to be granted again`)
            } else {
              toast('File access needs to be granted again', 'warning')
            }
            return false
          }
          const file = await handle.getFile()
          if (doc.lastModified != null && file.lastModified !== doc.lastModified) {
            suspendAutosave(doc.id)
            setDialog({ type: 'conflict', docId: doc.id })
            return false
          }
          const saved = await writeDoc(doc, handle, { silent: silent || auto })
          if (saved) suspendedAutosaveRef.current.delete(doc.id)
          return saved
        } catch (error) {
          if (auto) {
            suspendAutosave(doc.id, `Autosave paused for ${doc.name}: ${error.message}`)
          } else {
            toastError(error)
          }
          return false
        } finally {
          markSaving(doc.id, false)
        }
      }
    }

    return saveDocAs(doc, { silent })
  }

  function suggestedSaveName(doc) {
    if (extname(doc.name)) return doc.name
    const sample = sampleNameForLanguage(doc.language?.id)
    const sampleExt = sample ? extname(sample) : ''
    return sampleExt ? `${doc.name}.${sampleExt}` : doc.name
  }

  async function saveDocAs(doc, { silent = false } = {}) {
    const text = doc.text
    const bytes = encodeText(normalizeEol(text, doc.eol), doc.encoding, doc.bom)
    if (fsaSupported()) {
      try {
        const handle = await pickSaveFile(suggestedSaveName(doc))
        await writeHandleBytes(handle, bytes)
        const handleKey = await registerHandle(handle)
        let lastModified = null
        try {
          lastModified = (await handle.getFile()).lastModified
        } catch {
          // ignore
        }
        patchDoc(doc.id, {
          name: handle.name,
          path: '',
          source: { kind: 'disk', handleKey, workspaceId: null },
          savedText: text,
          lastModified,
          readOnly: false,
          language: detectLanguage(handle.name),
        })
        addRecent({ name: handle.name, path: '', kind: 'disk', handleKey, workspaceId: null })
        if (!silent) toast(`Saved ${handle.name}`, 'success', { detail: formatBytes(bytes.length) })
        return true
      } catch (error) {
        if (error.name === 'AbortError') return false
        if (error.name !== 'SecurityError' && error.name !== 'NotAllowedError') {
          toastError(error)
          return false
        }
      }
    }

    downloadBytes(doc.name, encodeText(normalizeEol(text, doc.eol), doc.encoding, doc.bom), mimeForName(doc.name))
    patchDoc(doc.id, { savedText: text })
    if (!silent) {
      toast(`Downloaded ${doc.name}`, 'success', {
        detail: 'This Chrome build cannot write through a picker here; a copy was downloaded.',
      })
    }
    return true
  }

  async function saveCopy(id = activeIdRef.current) {
    const doc = docsRef.current.find((entry) => entry.id === id)
    if (!doc) return
    downloadBytes(doc.name, encodeText(normalizeEol(doc.text, doc.eol), doc.encoding, doc.bom), mimeForName(doc.name))
    toast(`Downloaded a copy of ${doc.name}`, 'info')
  }

  async function saveAll() {
    let count = 0
    for (const doc of docsRef.current) {
      if (!isDirty(doc) || doc.source.kind !== 'disk') continue
      if (await saveDoc(doc.id)) count += 1
    }
    toast(count ? `Saved ${count} file${count === 1 ? '' : 's'}` : 'Nothing to save', 'info')
  }

  async function revertDoc(id = activeIdRef.current) {
    const doc = docsRef.current.find((entry) => entry.id === id)
    if (!doc) return
    suspendedAutosaveRef.current.delete(doc.id)
    if (doc.source.kind !== 'disk' || !doc.source.handleKey) {
      patchDoc(doc.id, { text: doc.savedText })
      toast(`Reverted ${doc.name}`, 'info')
      return
    }
    const handle = handlesRef.current.get(doc.source.handleKey)
    if (!handle) {
      toast('That file handle is no longer available', 'warning')
      return
    }
    try {
      const { bytes, file } = await readHandleBytes(handle)
      const decoded = decodeBytes(bytes)
      const text = normalizeEol(decoded.text, 'lf')
      patchDoc(doc.id, {
        text,
        savedText: text,
        eol: detectEol(decoded.text).eol,
        encoding: decoded.encoding,
        bom: decoded.bom,
        lastModified: file.lastModified,
      })
      toast(`Reverted ${doc.name} to disk`, 'info')
    } catch (error) {
      toastError(error)
    }
  }

  function doCloseDoc(id) {
    const list = docsRef.current
    const index = list.findIndex((doc) => doc.id === id)
    if (index < 0) return
    const next = list.filter((doc) => doc.id !== id)
    docsRef.current = next
    setDocs(next)
    suspendedAutosaveRef.current.delete(id)
    const timer = autosaveTimersRef.current.get(id)
    if (timer) {
      clearTimeout(timer)
      autosaveTimersRef.current.delete(id)
    }
    void db.del('docs', id).catch(() => {})
    if (activeIdRef.current === id) {
      const replacement = next[Math.min(index, next.length - 1)] ?? null
      setActiveId(replacement?.id ?? null)
      setCursor(null)
    }
  }

  function closeDoc(id = activeIdRef.current) {
    const doc = docsRef.current.find((entry) => entry.id === id)
    if (!doc) return
    if (isDirty(doc)) {
      setDialog({ type: 'close-dirty', docId: doc.id })
      return
    }
    doCloseDoc(doc.id)
  }

  function closeAll() {
    const dirty = docsRef.current.filter(isDirty)
    for (const doc of docsRef.current) {
      if (!isDirty(doc)) doCloseDoc(doc.id)
    }
    if (dirty.length) {
      toast(`${dirty.length} unsaved file${dirty.length === 1 ? '' : 's'} left open`, 'warning')
    }
  }

  async function forceSave(docId) {
    const doc = docsRef.current.find((entry) => entry.id === docId)
    const handle = doc?.source?.handleKey ? handlesRef.current.get(doc.source.handleKey) : null
    if (!doc || !handle) {
      toast('The original file is not available; use Save As', 'warning')
      return
    }
    markSaving(doc.id, true)
    try {
      const saved = await writeDoc(doc, handle)
      if (saved) suspendedAutosaveRef.current.delete(doc.id)
    } catch (error) {
      toastError(error)
    } finally {
      markSaving(doc.id, false)
    }
  }

  function withView(action) {
    const view = getView()
    if (view) action(view)
  }

  function doUndo() {
    withView(undo)
  }

  function doRedo() {
    withView(redo)
  }

  async function doCopy() {
    const view = getView()
    if (!view) return
    const { from, to } = view.state.selection.main
    const text = view.state.sliceDoc(from, to)
    if (!text) return
    try {
      await navigator.clipboard.writeText(text)
      toast('Copied to clipboard', 'info')
    } catch (error) {
      toastError(error)
    }
  }

  async function doCut() {
    const view = getView()
    if (!view) return
    const { from, to } = view.state.selection.main
    const text = view.state.sliceDoc(from, to)
    if (!text) return
    try {
      await navigator.clipboard.writeText(text)
      view.dispatch({ changes: { from, to, insert: '' }, selection: { anchor: from } })
      view.focus()
    } catch (error) {
      toastError(error)
    }
  }

  async function doPaste() {
    const view = getView()
    if (!view) return
    try {
      const text = await navigator.clipboard.readText()
      view.dispatch(view.state.replaceSelection(text))
      view.focus()
    } catch (error) {
      toastError(error)
    }
  }

  function doSelectAll() {
    withView((view) => view.dispatch({ selection: { anchor: 0, head: view.state.doc.length } }))
  }

  function doFind() {
    withView(openSearchPanel)
  }

  function doGotoLine() {
    withView(gotoLine)
  }

  function applyTransform(id) {
    const view = getView()
    const doc = activeDocRef.current
    if (!view || !doc) return
    const { from, to } = view.state.selection.main
    const selected = from !== to
    const source = selected ? view.state.sliceDoc(from, to) : doc.text
    try {
      const output = TRANSFORMS[id](source, prefsRef.current.tabSize)
      if (selected) {
        view.dispatch({
          changes: { from, to, insert: output },
          selection: { anchor: from, head: from + output.length },
        })
      } else {
        view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: output } })
      }
    } catch (error) {
      toastError(error)
    }
  }

  async function copyHash() {
    const view = getView()
    const doc = activeDocRef.current
    if (!doc) return
    const { from, to } = view?.state.selection.main ?? { from: 0, to: 0 }
    const source = from !== to ? view.state.sliceDoc(from, to) : doc.text
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(source))
    const hex = [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
    try {
      await navigator.clipboard.writeText(hex)
      toast('SHA-256 copied', 'success', { detail: `${hex.slice(0, 32)}…` })
    } catch {
      toast('SHA-256', 'info', { detail: hex })
    }
  }

  async function formatConfigFor(doc) {
    if (doc.source.kind !== 'disk' || !doc.source.workspaceId) return null
    const workspace = workspacesRef.current.find((entry) => entry.id === doc.source.workspaceId)
    if (!workspace?.handle) return null
    try {
      return await loadFormatConfig(workspace.handle, doc.path)
    } catch (error) {
      console.warn('notatnik: formatting config could not be read', error)
      return null
    }
  }

  async function formatWithParser(doc, parser, { compare: compareMode = false } = {}) {
    if (doc.text.length > prefsRef.current.formatLimit) {
      toast(`File is larger than the format limit (${formatBytes(prefsRef.current.formatLimit)})`, 'warning')
      return
    }
    setJob({ label: 'Formatting with Prettier…', detail: doc.name })
    try {
      const config = await formatConfigFor(doc)
      const options = prettierOptionsFrom({
        prefs: prefsRef.current,
        rc: config?.rc,
        editorconfig: config?.editorconfig,
      })
      const left = { title: doc.name, text: doc.text, docId: doc.id, readOnly: doc.readOnly }
      const result = await runTool({ kind: 'format', text: doc.text, parser, options })
      if (compareMode) {
        setCompare({
          key: newId('cmp'),
          left,
          right: { title: `${doc.name} (formatted)`, text: result.text, readOnly: true },
        })
        if (config?.note) toast(config.note, 'warning')
        return
      }
      patchDoc(doc.id, { text: result.text })
      const change = result.bytesBefore ? Math.round((1 - result.bytesAfter / result.bytesBefore) * 100) : 0
      toast(`Formatted ${doc.name}`, 'success', {
        detail: `${formatBytes(result.bytesBefore)} → ${formatBytes(result.bytesAfter)}${
          change ? ` (${change > 0 ? '−' : '+'}${Math.abs(change)}%)` : ''
        }${config?.rcName ? ` · ${config.rcName}` : ''}`,
        action: {
          label: 'Undo',
          run: () => {
            const view = getView()
            if (view) undo(view)
          },
        },
      })
      if (config?.note) toast(config.note, 'warning')
    } catch (error) {
      toastError(error)
    } finally {
      setJob(null)
    }
  }

  function openFormatLanguageDialog({ compare = false } = {}) {
    const doc = activeDocRef.current
    if (!doc) return
    setDialog({ type: 'format-language', docId: doc.id, compare })
  }

  async function formatDoc({ compare: compareMode = false } = {}) {
    const doc = activeDocRef.current
    if (!doc) return
    const parser = doc.language?.parser
    if (!parser) {
      openFormatLanguageDialog({ compare: compareMode })
      return
    }
    await formatWithParser(doc, parser, { compare: compareMode })
  }

  async function formatDocAs(languageId, { compare: compareMode = false } = {}) {
    const doc = activeDocRef.current
    const choice = FORMAT_LANGUAGE_CHOICES.find((entry) => entry.id === languageId)
    if (!doc || !choice) return
    const language = { id: choice.id, label: choice.label, parser: choice.parser }
    patchDoc(doc.id, { language })
    await formatWithParser({ ...doc, language }, choice.parser, { compare: compareMode })
  }

  async function minifyDoc(kind) {
    const doc = activeDocRef.current
    if (!doc) return
    if (kind === 'js' && ['typescript', 'tsx'].includes(doc.language?.id)) {
      toast('Terser cannot parse TypeScript; format it, or minify the compiled JavaScript', 'warning')
      return
    }
    if (kind === 'css' && ['scss', 'less'].includes(doc.language?.id)) {
      toast('csso only understands plain CSS; compile SCSS/Less first', 'warning')
      return
    }
    if (doc.text.length > prefsRef.current.formatLimit) {
      toast(`File is larger than the format limit (${formatBytes(prefsRef.current.formatLimit)})`, 'warning')
      return
    }
    setJob({ label: `Minifying ${kind.toUpperCase()}…`, detail: doc.name })
    try {
      const result = await runTool({ kind, text: doc.text })
      patchDoc(doc.id, { text: result.text })
      const change = result.bytesBefore ? Math.round((1 - result.bytesAfter / result.bytesBefore) * 100) : 0
      toast(`Minified ${doc.name}`, 'success', {
        detail: `${formatBytes(result.bytesBefore)} → ${formatBytes(result.bytesAfter)} (−${change}%)`,
        action: { label: 'Undo', run: () => { const view = getView(); if (view) undo(view) } },
      })
    } catch (error) {
      toastError(error)
    } finally {
      setJob(null)
    }
  }

  function showStats() {
    const doc = activeDocRef.current
    if (!doc) return
    setDialog({ type: 'stats', stats: textStats(doc.text), name: doc.name })
  }

  function captureToSource(capture) {
    return {
      selection: 'tab',
      tabId: capture.tabId ?? null,
      tabExtract: capture.tabExtract ?? 'dom',
      tabTitle: capture.title,
      capturedText: capture.text,
      capturedTitle: capture.title,
      capturedUrl: capture.url,
      capturedContentType: capture.contentType,
      capturedAt: capture.fetchedAt,
    }
  }

  async function openSourcesComparison(sources, referenceIndex = 0) {
    if (!Array.isArray(sources) || sources.length < 2) return
    const capped = sources.slice(0, MAX_COMPARE_SOURCES)
    setJob({ label: 'Preparing comparison…' })
    try {
      if (capped.length > 2) {
        const tooLarge = capped.find(
          (source) =>
            String(source.text ?? '').length > MAX_COMPARE_BYTES ||
            String(source.text ?? '').split('\n').length > MAX_COMPARE_LINES,
        )
        if (tooLarge) {
          throw new Error(
            `${tooLarge.title} is too large for multi-file compare (limit ${MAX_COMPARE_LINES.toLocaleString()} lines or 2 MB)`,
          )
        }
      }
      setJob({ label: 'Formatting comparison…' })
      const prepared = await prepareComparisonSources(
        capped.map((source) => ({ ...source, rawText: source.rawText ?? source.text })),
      )
      if (prepared.sources.length === 2) {
        setCompare({
          key: newId('cmp'),
          left: prepared.sources[0],
          right: prepared.sources[1],
          formatted: prepared.formatted,
          canFormat: prepared.canFormat,
        })
      } else {
        setCompare({
          key: newId('cmp'),
          sources: prepared.sources,
          referenceIndex: Math.min(Math.max(0, referenceIndex), prepared.sources.length - 1),
          formatted: prepared.formatted,
          canFormat: prepared.canFormat,
        })
      }
    } catch (error) {
      toastError(error)
    } finally {
      setJob(null)
    }
  }

  async function consumePendingDevtools() {
    if (consumeDevtoolsRef.current || !globalThis.chrome?.storage?.session) return
    consumeDevtoolsRef.current = true
    try {
      const stored = await chrome.storage.session.get('pendingDevtoolsCompare')
      const sources = Array.isArray(stored?.pendingDevtoolsCompare)
        ? stored.pendingDevtoolsCompare
        : []
      if (!sources.length) return
      await chrome.storage.session.remove('pendingDevtoolsCompare')
      await openSourcesComparison(sources)
    } catch (error) {
      console.warn('notatnik: could not consume DevTools comparison', error)
    } finally {
      consumeDevtoolsRef.current = false
    }
  }

  async function consumePendingCaptures() {
    if (consumeCaptureRef.current || !globalThis.chrome?.storage?.session) return
    consumeCaptureRef.current = true
    try {
      const stored = await chrome.storage.session.get('pendingCompareCaptures')
      const captures = Array.isArray(stored?.pendingCompareCaptures)
        ? stored.pendingCompareCaptures
        : []
      if (!captures.length) return
      await chrome.storage.session.remove('pendingCompareCaptures')
      const sources = captures.slice(0, 4).map(captureToSource)
      if (sources.length === 1 && activeIdRef.current) {
        sources.push({ selection: `doc:${activeIdRef.current}` })
      }
      openComparePicker({ sources })
    } catch (error) {
      console.warn('notatnik: could not consume captured pages', error)
    } finally {
      consumeCaptureRef.current = false
    }
  }

  // URL compare is a compare tab of its own kind: same persistence, tab bar and
  // session restore as file comparisons, but two to four URL strings instead
  // of fetched snapshots, compared against a reference column.
  function openUrlCompare({ urls } = {}) {
    const seeded = (Array.isArray(urls) && urls.length ? urls : ['', ''])
      .slice(0, MAX_URL_COLUMNS)
      .map((entry) => ({
        id: entry?.id ?? newId('url'),
        text: String(entry?.text ?? entry ?? ''),
      }))
    const existing = comparisonsRef.current.find(
      (entry) => entry.kind === 'urls' && (entry.urls ?? []).every((url) => !url.text),
    )
    if (existing) {
      activateComparison(existing.id)
      return existing.id
    }
    setCompare({
      kind: 'urls',
      urls: seeded,
      referenceIndex: 0,
      options: { ...URL_COMPARE_DEFAULTS },
    })
    return null
  }

  function updateUrlComparison(id, patch) {
    updateComparison(id, (entry) => {
      const next = normaliseUrlRecord({ ...entry, ...patch })
      return { ...next, title: compareTitle(next) }
    })
  }

  function openComparePicker(options = {}) {
    setDialog({
      type: 'compare-picker',
      files: [],
      tabs: [],
      initialSources: options.sources,
    })
    const workspace = activeWorkspaceRef.current
    if (workspace?.handle) {
      void listWorkspaceFiles(workspace.handle, { ignores: prefsRef.current.ignores, maxFiles: 1000 })
        .then((files) => {
          setDialog((current) => (current?.type === 'compare-picker' ? { ...current, files } : current))
        })
        .catch(() => {})
    }
    void listOpenTabs()
      .then((tabs) => {
        setDialog((current) => (current?.type === 'compare-picker' ? { ...current, tabs } : current))
      })
      .catch(() => {})
  }

  function sideRequest(side) {
    const method = String(side.request?.method || 'GET').toUpperCase()
    const raw = side.request?.headers
    const headers = raw && typeof raw === 'object' ? raw : parseHeaderText(raw ?? '')
    return {
      method,
      headers,
      body: side.request?.body ?? '',
    }
  }

  function remoteSource(result, extra = {}) {
    return {
      ...extra,
      title: result.name || extra.title || 'remote.txt',
      text: result.text,
      rawText: result.text,
      readOnly: true,
      originalReadOnly: true,
      meta: {
        status: result.status ?? null,
        statusText: result.statusText ?? '',
        contentType: result.contentType ?? '',
        finalUrl: result.finalUrl ?? extra.url ?? '',
        fetchedAt: result.fetchedAt ?? Date.now(),
        bytes: result.bytes ?? new TextEncoder().encode(result.text).length,
        duration: result.duration ?? null,
        fetchMode: result.fetchMode ?? extra.fetchMode ?? 'browser',
      },
    }
  }

  async function resolveSide(side) {
    if (!side.selection) throw new Error('Choose both sides to compare')
    if (side.selection.startsWith('doc:')) {
      const doc = docsRef.current.find((entry) => entry.id === side.selection.slice(4))
      if (!doc) throw new Error('That file is no longer open')
      return {
        kind: 'doc',
        title: doc.name,
        path: docPathLabel(doc, workspacesRef.current) || null,
        text: doc.text,
        rawText: doc.text,
        docId: doc.id,
        readOnly: doc.readOnly,
        originalReadOnly: doc.readOnly,
        language: doc.language,
      }
    }
    if (side.selection.startsWith('file:')) {
      const path = side.selection.slice(5)
      const workspace = activeWorkspaceRef.current
      if (!workspace?.handle) throw new Error('Open a folder first')
      const handle = await getHandleByPath(workspace.handle, path)
      if (!handle) throw new Error(`${path} was not found`)
      const docId = await openHandle(handle, { workspace, path, name: basename(path) })
      const doc = docsRef.current.find((entry) => entry.id === docId)
      if (!doc) throw new Error('That file could not be opened')
      return {
        kind: 'file',
        title: doc.name,
        text: doc.text,
        rawText: doc.text,
        docId: doc.id,
        path: docPathLabel(doc, workspacesRef.current),
        language: doc.language,
        readOnly: doc.readOnly,
        originalReadOnly: doc.readOnly,
      }
    }
    if (side.selection === 'clipboard') {
      const text = await navigator.clipboard.readText()
      return {
        kind: 'clipboard',
        title: 'Clipboard',
        text,
        rawText: text,
        readOnly: true,
        originalReadOnly: true,
      }
    }
    if (side.selection === 'tab') {
      const captured = side.capturedText != null
      if (captured) {
        return {
          kind: 'tab',
          tabId: side.tabId ?? null,
          tabExtract: side.tabExtract ?? 'dom',
          title: side.capturedTitle || side.tabTitle || 'Captured tab',
          text: side.capturedText,
          rawText: side.capturedText,
          readOnly: true,
          originalReadOnly: true,
          meta: {
            status: null,
            statusText: '',
            contentType: side.capturedContentType ?? '',
            finalUrl: side.capturedUrl ?? side.url ?? '',
            fetchedAt: side.capturedAt ?? Date.now(),
            bytes: new TextEncoder().encode(side.capturedText).length,
            duration: null,
            fetchMode: 'tab',
          },
        }
      }
      if (!side.tabId) throw new Error('Choose an open tab')
      const capture = await captureTab(side.tabId, side.tabExtract ?? 'dom')
      return {
        ...capture,
        rawText: capture.text,
        readOnly: true,
        originalReadOnly: true,
        language: detectLanguage(fileNameFromUrl(capture.tabUrl || '')),
      }
    }
    if (side.selection === 'url') {
      const url = side.url?.trim()
      if (!url) throw new Error('Enter a URL')
      const request = sideRequest(side)
      const fetchMode = side.fetchMode === 'local-ops' ? 'local-ops' : 'browser'
      if (fetchMode === 'browser') {
        const allowed = await requestOriginPermission(url)
        if (!allowed) throw new Error('Access to that address was not granted')
      }
      const result =
        fetchMode === 'local-ops'
          ? await fetchViaLocalOps({
              baseUrl: prefsRef.current.localOpsUrl || DEFAULT_LOCAL_OPS_URL,
              token: prefsRef.current.localOpsToken,
              url,
              ...request,
            })
          : await fetchRemoteText(url, request)
      return remoteSource(result, {
        kind: 'url',
        url,
        fetchMode,
        request,
        language: detectLanguage(fileNameFromUrl(url)),
      })
    }
    throw new Error('Unknown comparison source')
  }

  function parserForSource(source) {
    if (source.language?.parser) return source.language.parser
    const byName = detectLanguage(source.title || source.url || '').parser
    if (byName) return byName
    const type = String(source.meta?.contentType || '').toLowerCase()
    if (type.includes('json')) return 'json'
    if (type.includes('html')) return 'html'
    if (type.includes('css')) return 'css'
    if (type.includes('javascript')) return 'babel'
    if (type.includes('yaml')) return 'yaml'
    if (type.includes('markdown')) return 'markdown'
    if (type.includes('xml') || type.includes('svg')) return 'xml'
    return null
  }

  async function normalizeComparisonSource(source) {
    const parser = parserForSource(source)
    if (!parser || source.text.length > prefsRef.current.formatLimit) {
      return { ...source, formattedText: null, parser }
    }
    try {
      const result = await runTool({
        kind: 'format',
        text: source.text,
        parser,
        options: prettierOptionsFrom({ prefs: prefsRef.current }),
      })
      return { ...source, formattedText: result.text, parser }
    } catch {
      return { ...source, formattedText: null, parser }
    }
  }

  function applySourceFormat(source, formatted) {
    const raw = source.rawText ?? source.text
    const readOnly = formatted ? true : Boolean(source.originalReadOnly ?? source.readOnly)
    return {
      ...source,
      rawText: raw,
      text: formatted && source.formattedText ? source.formattedText : raw,
      readOnly,
    }
  }

  async function prepareComparisonSources(sources) {
    const normalized = await Promise.all(sources.map(normalizeComparisonSource))
    const canFormat = normalized.some((source) => source.formattedText != null)
    const formatted = canFormat
    return {
      sources: normalized.map((source) => applySourceFormat(source, formatted)),
      formatted,
      canFormat,
    }
  }

  function updateComparison(id, updater) {
    setComparisons((current) => {
      const next = current.map((entry) => (entry.id === id ? updater(entry) : entry))
      comparisonsRef.current = next
      return next
    })
  }

  function updateComparisonEdit(id, side, text) {
    const session = comparisonsRef.current.find((entry) => entry.id === id)
    if (!session || session.formatted || !session[side === 'a' ? 'left' : 'right']) return
    const source = side === 'a' ? session.left : session.right
    source.text = text
    source.rawText = text
    const timers = compareSaveTimersRef.current
    const running = timers.get(id)
    if (running) clearTimeout(running)
    timers.set(
      id,
      setTimeout(() => {
        timers.delete(id)
        void db.put('compares', session).catch(() => {})
      }, 500),
    )
  }

  function toggleComparisonFormat(id) {
    const session = comparisonsRef.current.find((entry) => entry.id === id)
    if (!session || !session.canFormat) return
    const formatted = !session.formatted
    updateComparison(id, (entry) => ({
      ...entry,
      formatted,
      ...(entry.sources
        ? { sources: entry.sources.map((source) => applySourceFormat(source, formatted)) }
        : {
            left: applySourceFormat(entry.left, formatted),
            right: applySourceFormat(entry.right, formatted),
          }),
    }))
  }

  async function compareFromPicker(input, pickedReference = 0) {
    setDialog(null)
    setJob({ label: 'Preparing comparison…' })
    try {
      const sides = Array.isArray(input) ? input : [input]
      const resolved = await Promise.all(sides.map(resolveSide))
      if (resolved.length > 2) {
        const tooLarge = resolved.find(
          (source) =>
            source.text.length > MAX_COMPARE_BYTES ||
            source.text.split('\n').length > MAX_COMPARE_LINES,
        )
        if (tooLarge) {
          throw new Error(
            `${tooLarge.title} is too large for multi-file compare (limit ${MAX_COMPARE_LINES.toLocaleString()} lines or 2 MB)`,
          )
        }
      }
      setJob({ label: 'Formatting comparison…' })
      const prepared = await prepareComparisonSources(resolved)
      if (prepared.sources.length === 2) {
        setCompare({
          key: newId('cmp'),
          left: prepared.sources[0],
          right: prepared.sources[1],
          formatted: prepared.formatted,
          canFormat: prepared.canFormat,
        })
      } else {
        setCompare({
          key: newId('cmp'),
          sources: prepared.sources,
          referenceIndex: Math.min(Math.max(0, pickedReference), prepared.sources.length - 1),
          formatted: prepared.formatted,
          canFormat: prepared.canFormat,
        })
      }
    } catch (error) {
      toastError(error)
    } finally {
      setJob(null)
    }
  }

  async function refetchComparisonSource(source) {
    if (source.kind === 'tab' || source.tabId) {
      if (!source.tabId) throw new Error('That tab is no longer available')
      const capture = await captureTab(source.tabId, source.tabExtract ?? 'dom')
      return {
        ...source,
        ...capture,
        title: source.title || capture.title,
        rawText: capture.text,
        readOnly: true,
        originalReadOnly: true,
      }
    }
    if (source.kind === 'url' || source.kind === 'devtools' || source.url) {
      const url = source.url
      if (!url) throw new Error('That source has no URL')
      const request = source.request ?? { method: 'GET', headers: {}, body: '' }
      const fetchMode = source.fetchMode === 'local-ops' ? 'local-ops' : 'browser'
      let result
      if (fetchMode === 'local-ops') {
        result = await fetchViaLocalOps({
          baseUrl: prefsRef.current.localOpsUrl || DEFAULT_LOCAL_OPS_URL,
          token: prefsRef.current.localOpsToken,
          url,
          method: request.method || 'GET',
          headers: request.headers || {},
          body: request.body || '',
        })
      } else {
        const allowed = await requestOriginPermission(url)
        if (!allowed) throw new Error('Access to that address was not granted')
        result = await fetchRemoteText(url, request)
      }
      return remoteSource(result, {
        ...source,
        kind: source.kind || 'url',
        title: source.title || result.name,
        url,
        fetchMode,
        request,
      })
    }
    if (source.docId) {
      const doc = docsRef.current.find((entry) => entry.id === source.docId)
      if (!doc) throw new Error('That file is no longer open')
      return {
        ...source,
        text: doc.text,
        rawText: doc.text,
        readOnly: doc.readOnly,
        originalReadOnly: doc.readOnly,
        meta: {
          ...source.meta,
          fetchedAt: Date.now(),
          error: null,
        },
      }
    }
    throw new Error('This source cannot be refreshed')
  }

  async function refreshComparisonSources(id) {
    const session = comparisonsRef.current.find((entry) => entry.id === id)
    if (!session) return
    const original = session.sources ?? [session.left, session.right].filter(Boolean)
    const refreshable = original.filter(
      (source) => source && (source.url || source.tabId || source.docId),
    )
    if (!refreshable.length) {
      toast('Only URL, tab and open-file sources can be refreshed', 'info')
      return
    }
    setJob({ label: 'Refreshing comparison…' })
    const updated = [...original]
    let changed = false
    try {
      for (let index = 0; index < original.length; index += 1) {
        const source = original[index]
        if (!source || !(source.url || source.tabId || source.docId)) continue
        try {
          const fresh = await refetchComparisonSource(source)
          const normalized = await normalizeComparisonSource({
            ...fresh,
            rawText: fresh.rawText ?? fresh.text,
          })
          updated[index] = applySourceFormat(normalized, session.formatted)
          changed = true
        } catch (error) {
          updated[index] = {
            ...source,
            meta: { ...source.meta, error: error.message, errorAt: Date.now() },
          }
          toast(`Could not refresh ${source.title}: ${error.message}`, 'warning')
        }
      }
      if (!changed) return
      const canFormat = updated.some((source) => source.formattedText != null)
      updateComparison(id, (entry) => {
        const next = {
          ...entry,
          canFormat,
          ...(entry.sources ? { sources: updated } : { left: updated[0], right: updated[1] }),
        }
        return { ...next, title: compareTitle(next) }
      })
      toast('Comparison refreshed', 'success')
    } finally {
      setJob(null)
    }
  }

  function openCompareSource(source) {
    setCompare(null)
    if (source.docId && docsRef.current.some((doc) => doc.id === source.docId)) {
      showDocument(source.docId)
      return
    }
    openCompareAsDoc(source.title, source.text)
  }

  function compareWithSelected() {
    const leftDoc = docsRef.current.find((entry) => entry.id === pendingCompareId)
    const rightDoc = activeDocRef.current
    if (!leftDoc || !rightDoc || leftDoc.id === rightDoc.id) {
      toast('Select one file for compare, then open another', 'warning')
      return
    }
    setCompare({
      key: newId('cmp'),
      left: {
        title: leftDoc.name,
        text: leftDoc.text,
        docId: leftDoc.id,
        readOnly: leftDoc.readOnly,
      },
      right: {
        title: rightDoc.name,
        text: rightDoc.text,
        docId: rightDoc.id,
        readOnly: rightDoc.readOnly,
      },
    })
    setPendingCompareId(null)
  }

  async function compareWithClipboard() {
    const doc = activeDocRef.current
    if (!doc) {
      toast('Open a file first', 'warning')
      return
    }
    try {
      const text = await navigator.clipboard.readText()
      setCompare({
        key: newId('cmp'),
        left: { title: doc.name, text: doc.text, docId: doc.id, readOnly: doc.readOnly },
        right: { title: 'Clipboard', text, readOnly: true },
      })
    } catch (error) {
      toastError(error)
    }
  }

  function applyCompareText(docId, text) {
    patchDoc(docId, { text })
    const doc = docsRef.current.find((entry) => entry.id === docId)
    toast(`Applied comparison to ${doc?.name ?? 'file'} buffer`, 'success')
  }

  function openCompareAsDoc(title, text) {
    const doc = makeDoc({ name: basename(title) || 'compare.txt', text })
    addDocs([doc])
    showDocument(doc.id)
    toast(`Opened ${doc.name} as a new file`, 'success')
  }

  async function openMatch(entry, match) {
    if (entry.docId) {
      showDocument(entry.docId)
      setPendingReveal({ docId: entry.docId, line: match.line, column: match.column, length: match.to - match.from })
      return
    }
    const workspace = activeWorkspaceRef.current
    if (!workspace?.handle) return
    const handle = entry.handle ?? (await getHandleByPath(workspace.handle, entry.path))
    if (!handle) {
      toast('That file was not found', 'warning')
      return
    }
    const docId = await openHandle(handle, { workspace, path: entry.path, name: entry.name })
    if (docId) setPendingReveal({ docId, line: match.line, column: match.column, length: match.to - match.from })
  }

  function newFileIn(dirPath) {
    const workspace = activeWorkspaceRef.current
    if (!workspace?.handle) return
    setDialog({
      type: 'prompt',
      title: 'New file',
      label: `Name in ${dirPath || workspace.name}`,
      initialValue: 'untitled.txt',
      confirmLabel: 'Create',
      onSubmit: async (name) => {
        setDialog(null)
        try {
          const path = joinPath(dirPath, name)
          const handle = await createFileAtPath(workspace.handle, path, '')
          await openHandle(handle, { workspace, path, name })
          setRefreshToken((value) => value + 1)
        } catch (error) {
          toastError(error)
        }
      },
    })
  }

  function newFolderIn(dirPath) {
    const workspace = activeWorkspaceRef.current
    if (!workspace?.handle) return
    setDialog({
      type: 'prompt',
      title: 'New folder',
      label: `Name in ${dirPath || workspace.name}`,
      initialValue: 'new-folder',
      confirmLabel: 'Create',
      onSubmit: async (name) => {
        setDialog(null)
        try {
          await ensureDirectory(workspace.handle, joinPath(dirPath, name))
          setRefreshToken((value) => value + 1)
        } catch (error) {
          toastError(error)
        }
      },
    })
  }

  function renameEntry(workspace, entry) {
    setDialog({
      type: 'prompt',
      title: `Rename ${entry.kind === 'directory' ? 'folder' : 'file'}`,
      label: entry.path,
      initialValue: entry.name,
      confirmLabel: 'Rename',
      onSubmit: async (name) => {
        setDialog(null)
        if (name === entry.name) return
        try {
          await renameAtPath(workspace.handle, entry.path, name)
          const nextPath = joinPath(dirname(entry.path), name)
          const next = docsRef.current.map((doc) => {
            if (doc.source.workspaceId !== workspace.id) return doc
            if (doc.path === entry.path) return { ...doc, path: nextPath, name, language: detectLanguage(name) }
            if (doc.path.startsWith(`${entry.path}/`)) {
              return { ...doc, path: nextPath + doc.path.slice(entry.path.length) }
            }
            return doc
          })
          docsRef.current = next
          setDocs(next)
          setRefreshToken((value) => value + 1)
          toast(`Renamed to ${name}`, 'success')
        } catch (error) {
          toastError(error)
        }
      },
    })
  }

  function deleteEntry(workspace, entry) {
    const affected = docsRef.current.filter(
      (doc) =>
        doc.source.workspaceId === workspace.id &&
        (doc.path === entry.path || doc.path.startsWith(`${entry.path}/`)),
    )
    setDialog({
      type: 'confirm',
      title: `Delete ${entry.name}?`,
      message:
        `${entry.kind === 'directory' ? 'The folder and everything inside it' : 'The file'} will be removed from disk.` +
        (affected.length ? ` ${affected.length} open tab(s) will be closed.` : ''),
      confirmLabel: 'Delete',
      tone: 'danger',
      onConfirm: async () => {
        setDialog(null)
        try {
          await deleteAtPath(workspace.handle, entry.path)
          for (const doc of affected) {
            removeDocState(doc.id)
            void db.del('docs', doc.id)
          }
          if (affected.some((doc) => doc.id === activeIdRef.current)) {
            setActiveId(docsRef.current[0]?.id ?? null)
            setCursor(null)
          }
          setRefreshToken((value) => value + 1)
          toast(`Deleted ${entry.name}`, 'info')
        } catch (error) {
          toastError(error)
        }
      },
    })
  }

  function showPrompt(config) {
    setDialog({ type: 'prompt', ...config })
  }

  function openPalette(mode = 'commands') {
    const workspace = activeWorkspaceRef.current
    const baseItems =
      mode === 'files'
        ? [
            ...docsRef.current.map((doc) => ({
              id: `doc:${doc.id}`,
              label: doc.name,
              detail: doc.path || 'open',
              badge: 'open',
              kind: 'file',
              run: () => showDocument(doc.id),
            })),
            ...recentsRef.current
              .filter((recent) => !docsRef.current.some((doc) => doc.path && doc.path === recent.path))
              .map((recent) => ({
                id: `recent:${recent.id}`,
                label: recent.name,
                detail: recent.path || recent.url || 'recent',
                badge: 'recent',
                kind: 'file',
                run: () => void openRecent(recent),
              })),
          ]
        : commands
    setPalette({ mode, items: baseItems, loading: mode === 'files' && Boolean(workspace?.handle) })

    if (mode === 'files' && workspace?.handle) {
      void listWorkspaceFiles(workspace.handle, { ignores: prefsRef.current.ignores, maxFiles: 3000 })
        .then((files) => {
          setPalette((current) => {
            if (!current || current.mode !== 'files') return current
            const items = files
              .filter((file) => !docsRef.current.some((doc) => doc.path === file.path))
              .map((file) => ({
                id: `ws:${file.path}`,
                label: file.name,
                detail: file.path,
                badge: 'folder',
                kind: 'file',
                run: () => void openHandle(file.handle, { workspace, path: file.path, name: file.name }),
              }))
            return { ...current, loading: false, items: [...current.items, ...items] }
          })
        })
        .catch(() => setPalette((current) => (current ? { ...current, loading: false } : current)))
    }
  }

  const commands = useMemo(
    () => [
      { id: 'new', label: 'New file', shortcut: '⌥N', run: newDoc },
      { id: 'open-file', label: 'Open file…', shortcut: '⌘O', run: openFiles },
      { id: 'open-folder', label: 'Open folder…', shortcut: '⌘⇧O', run: openFolder },
      { id: 'open-url', label: 'Open URL…', run: () => setDialog({ type: 'url', task: 'open' }) },
      { id: 'save', label: 'Save', shortcut: '⌘S', run: () => void saveDoc() },
      { id: 'save-as', label: 'Save as…', shortcut: '⌘⇧S', run: () => void saveDoc(activeIdRef.current, { saveAs: true }) },
      { id: 'save-all', label: 'Save all', run: saveAll },
      { id: 'close-tab', label: 'Close tab', shortcut: '⌥W', run: () => closeDoc() },
      { id: 'format', label: 'Format document', shortcut: '⇧⌥F', run: () => void formatDoc() },
      { id: 'format-as', label: 'Format as… (choose language)', run: () => openFormatLanguageDialog() },
      { id: 'compare', label: 'Compare open files…', run: openComparePicker },
      { id: 'compare-urls', label: 'Compare URLs…', shortcut: '⌘⌥K', run: openUrlCompare },
      { id: 'compare-clipboard', label: 'Compare with clipboard', run: compareWithClipboard },
      { id: 'find-files', label: 'Find in files', shortcut: '⌘⇧F', run: () => { setFindOpen(true); setSidebarOpen(true) } },
      { id: 'settings', label: 'Settings', shortcut: '⌘,', run: () => setSettingsOpen(true) },
      { id: 'theme', label: 'Cycle theme', run: () => updatePrefs({ theme: nextTheme(prefsRef.current.theme) }) },
      { id: 'welcome', label: 'Show welcome page', shortcut: '⌥H', run: showWelcome },
      { id: 'sidebar', label: 'Toggle sidebar', run: () => setSidebarOpen((value) => !value) },
      { id: 'wrap', label: 'Toggle word wrap', shortcut: '⌥Z', run: () => updatePrefs({ wordWrap: !prefsRef.current.wordWrap }) },
      { id: 'stats', label: 'Document statistics', run: showStats },
      { id: 'hash', label: 'Copy SHA-256 of file/selection', run: copyHash },
    ],
    // Actions only read refs; the list is intentionally stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )

  useEffect(() => {
    const onKeyDown = (event) => {
      const mod = event.metaKey || event.ctrlKey
      const key = event.key.toLowerCase()

      if (mod && key === 's') {
        event.preventDefault()
        void saveDoc(activeIdRef.current, { saveAs: event.shiftKey })
        return
      }
      if (mod && key === 'p') {
        event.preventDefault()
        openPalette(event.shiftKey ? 'commands' : 'files')
        return
      }
      if (mod && key === 'f' && event.shiftKey) {
        event.preventDefault()
        setFindOpen(true)
        setSidebarOpen(true)
        return
      }
      if (mod && key === ',') {
        event.preventDefault()
        setSettingsOpen(true)
        return
      }
      if (mod && key === 'o') {
        event.preventDefault()
        if (event.shiftKey) void openFolder()
        else void openFiles()
        return
      }
      if (mod && event.altKey && key === 'd') {
        event.preventDefault()
        openComparePicker()
        return
      }
      if (mod && event.altKey && key === 'k') {
        event.preventDefault()
        openUrlCompare()
        return
      }
      if (!mod && event.altKey && key === 'w') {
        event.preventDefault()
        closeDoc()
        return
      }
      if (!mod && event.altKey && key === 'n') {
        event.preventDefault()
        newDoc()
        return
      }
      if (!mod && event.altKey && key === 'h') {
        event.preventDefault()
        showWelcome()
        return
      }
      if (!mod && event.altKey && key === 'z') {
        event.preventDefault()
        updatePrefs({ wordWrap: !prefsRef.current.wordWrap })
        return
      }
      if (!mod && event.altKey && /^[1-9]$/.test(key)) {
        event.preventDefault()
        const doc = docsRef.current[Number(key) - 1]
        if (doc) showDocument(doc.id)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!pendingReveal || pendingReveal.docId !== activeId) return undefined
    const frame = requestAnimationFrame(() => {
      const view = getView()
      if (!view) return
      const lineNumber = Math.min(Math.max(1, pendingReveal.line), view.state.doc.lines)
      const line = view.state.doc.line(lineNumber)
      const position = Math.min(line.to, line.from + Math.max(0, pendingReveal.column - 1))
      view.dispatch({
        selection: { anchor: position, head: Math.min(line.to, position + (pendingReveal.length ?? 0)) },
        scrollIntoView: true,
      })
      view.focus()
      setPendingReveal(null)
    })
    return () => cancelAnimationFrame(frame)
  }, [pendingReveal, activeId])

  useEffect(() => {
    const wasWelcome = wasWelcomeRef.current
    wasWelcomeRef.current = welcomeOpen
    if (compare) return undefined
    const frame = requestAnimationFrame(() => {
      const view = getView()
      view?.requestMeasure()
      if (wasWelcome && !welcomeOpen) view?.focus()
    })
    return () => cancelAnimationFrame(frame)
  }, [compare, welcomeOpen])

  useEffect(() => {
    const onFocus = async () => {
      const doc = activeDocRef.current
      if (!doc || doc.source.kind !== 'disk' || !doc.source.handleKey) return
      const handle = handlesRef.current.get(doc.source.handleKey)
      if (!handle) return
      try {
        const file = await handle.getFile()
        if (doc.lastModified == null || file.lastModified === doc.lastModified) return
        if (!isDirty(doc)) {
          suspendedAutosaveRef.current.delete(doc.id)
          const { bytes } = await readHandleBytes(handle)
          const decoded = decodeBytes(bytes)
          const text = normalizeEol(decoded.text, 'lf')
          patchDoc(doc.id, {
            text,
            savedText: text,
            eol: detectEol(decoded.text).eol,
            encoding: decoded.encoding,
            bom: decoded.bom,
            lastModified: file.lastModified,
          })
          toast(`${doc.name} changed on disk and was reloaded`, 'info')
        } else {
          suspendAutosave(doc.id)
          setDialog({ type: 'external', docId: doc.id })
        }
      } catch {
        // A deleted file is reported when the user saves.
      }
    }
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [])

  function handleEditorUpdate({ text, cursor: nextCursor, changed }) {
    if (nextCursor) setCursor(nextCursor)
    if (changed && text != null && activeIdRef.current) patchDoc(activeIdRef.current, { text })
  }

  function setDocLanguage(docId, languageId) {
    const choice = LANGUAGE_CHOICES.find((entry) => entry.id === languageId)
    if (!choice) return
    patchDoc(docId, {
      language: {
        id: choice.id,
        label: choice.label,
        ...(choice.parser ? { parser: choice.parser } : {}),
      },
    })
  }

  function changeEncoding(docId, value) {
    const [encoding, bomFlag] = value.split(':')
    patchDoc(docId, { encoding, bom: bomFlag === 'yes' })
  }

  return {
    ready,
    docs,
    activeDoc,
    activeId,
    prefs,
    workspaces,
    activeWorkspace,
    activeWorkspaceId,
    recents,
    cursor,
    savingIds,
    welcomeOpen,
    sidebarOpen,
    sidebarWidth,
    splitPercent,
    previewOpen,
    findOpen,
    refreshToken,
    compare,
    comparisons,
    activeComparisonId,
    pendingCompareId,
    palette,
    settingsOpen,
    dialog,
    toastState,
    job,
    editorRef,
    commands,
    setEditorView: (view) => {
      editorRef.current = view
    },
    actions: {
      updatePrefs,
      setPrefs: (next) => {
        prefsRef.current = next
        setPrefs(next)
      },
      setSidebarOpen: (value) => {
        setSidebarOpen(value)
        updatePrefs({ sidebarOpen: value })
      },
      setSidebarWidth: (width) => {
        setSidebarWidth(width)
        updatePrefs({ sidebarWidth: width })
      },
      setSplitPercent: (percent) => {
        setSplitPercent(percent)
        updatePrefs({ splitPercent: percent })
      },
      setPreviewOpen: (value) => {
        setPreviewOpen(value)
        updatePrefs({ previewOpen: value })
      },
      togglePreview: () => {
        const next = !prefsRef.current.previewOpen
        setPreviewOpen(next)
        updatePrefs({ previewOpen: next })
      },
      setFindOpen,
      setRefreshToken,
      setCompare,
      activateComparison,
      closeComparison,
      toggleComparisonFormat,
      refreshComparisonSources,
      updateComparisonEdit,
      closeCompare: closeComparison,
      setPalette,
      setSettingsOpen,
      setDialog,
      setToastState,
      setActiveId: showDocument,
      showWelcome,
      hideWelcome,
      newDoc,
      openFiles,
      openFolder,
      openDroppedItems,
      openUrl,
      openRecent,
      closeWorkspace,
      reconnectWorkspace,
      openHandle,
      saveDoc,
      saveDocAs,
      saveCopy,
      saveAll,
      revertDoc,
      closeDoc,
      closeAll,
      forceSave,
      doUndo,
      doRedo,
      doCopy,
      doCut,
      doPaste,
      doSelectAll,
      doFind,
      doGotoLine,
      applyTransform,
      copyHash,
      formatDoc,
      formatDocAs,
      openFormatLanguageDialog,
      setDocLanguage,
      minifyDoc,
      showStats,
      openComparePicker,
      openUrlCompare,
      updateUrlComparison,
      compareFromPicker,
      compareWithSelected,
      compareWithClipboard,
      applyCompareText,
      openCompareAsDoc,
      openCompareSource,
      openMatch,
      newFileIn,
      newFolderIn,
      renameEntry,
      deleteEntry,
      showPrompt,
      openPalette,
      changeEncoding,
      changeEol: (docId, eol) => patchDoc(docId, { eol }),
      forceCloseDoc: doCloseDoc,
      selectWorkspace: setActiveWorkspaceId,
      toast,
      toastError,
      handleEditorUpdate,
      setPendingCompareId,
      pendingReveal,
    },
  }
}
