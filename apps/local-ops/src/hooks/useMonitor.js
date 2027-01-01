import { useCallback, useEffect, useRef, useState } from 'react'

const SECTIONS = ['system', 'storage', 'processes', 'ports']
const EMPTY = { system: null, storage: null, processes: null, ports: null }
const STORAGE_POLL_MS = 1500

// Monitor is pull-based: each section loads when the page mounts, refreshes
// when the tab becomes visible again, and otherwise only when the reader asks.
// Calls are de-duplicated per section so a double click cannot run lsof twice.
// The disk scan runs in the background on the server, so the storage section
// is polled until it reports that the scan finished.
export function useMonitor(client) {
  const [data, setData] = useState(EMPTY)
  const [at, setAt] = useState({})
  const [loading, setLoading] = useState({})
  const [errors, setErrors] = useState({})

  const clientRef = useRef(client)
  const generation = useRef(0)
  const inflight = useRef(new Map())
  const pollTimer = useRef(null)

  useEffect(() => {
    clientRef.current = client
    generation.current += 1
    inflight.current.clear()
    if (pollTimer.current) {
      clearTimeout(pollTimer.current)
      pollTimer.current = null
    }
    setData(EMPTY)
    setAt({})
    setLoading({})
    setErrors({})
  }, [client])

  const load = useCallback(async (section = 'all', { fresh = false } = {}) => {
    const target = clientRef.current
    if (!target) return

    const names = section === 'all' ? SECTIONS : [section]
    const run = generation.current

    // Keep one poll scheduled while the server reports a scan in progress.
    function scheduleStoragePoll() {
      if (pollTimer.current) return
      pollTimer.current = setTimeout(() => {
        pollTimer.current = null
        load('storage')
      }, STORAGE_POLL_MS)
    }

    await Promise.all(
      names.map(async (name) => {
        const pending = inflight.current.get(name)
        if (pending) return pending

        setLoading((previous) => ({ ...previous, [name]: true }))

        const task = target
          .monitor(name, { fresh })
          .then((payload) => {
            if (run !== generation.current) return
            setData((previous) => ({
              ...previous,
              serverPid: payload.serverPid ?? previous.serverPid,
              [name]: payload[name],
            }))
            setAt((previous) => ({ ...previous, [name]: payload.at }))
            setErrors((previous) => ({ ...previous, [name]: null }))
            if (name === 'storage' && payload.storage?.scanning) scheduleStoragePoll()
          })
          .catch((error) => {
            if (run !== generation.current) return
            setErrors((previous) => ({ ...previous, [name]: error }))
          })
          .finally(() => {
            if (inflight.current.get(name) === task) inflight.current.delete(name)
            if (run !== generation.current) return
            setLoading((previous) => ({ ...previous, [name]: false }))
          })

        inflight.current.set(name, task)
        return task
      }),
    )
  }, [])

  useEffect(() => {
    if (!client) return undefined

    load('all')

    function onVisibility() {
      if (!document.hidden) load('all', { fresh: true })
    }

    document.addEventListener?.('visibilitychange', onVisibility)
    return () => {
      document.removeEventListener?.('visibilitychange', onVisibility)
      if (pollTimer.current) {
        clearTimeout(pollTimer.current)
        pollTimer.current = null
      }
    }
  }, [client, load])

  return {
    data,
    at,
    loading,
    errors,
    refresh: (section = 'all') => load(section, { fresh: true }),
  }
}
