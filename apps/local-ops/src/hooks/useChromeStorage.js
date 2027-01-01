import { useCallback, useEffect, useRef, useState } from 'react'
import { ext } from '../lib/webext.js'

// Reads/writes a single extension storage key. Falls back to plain React state
// when the extension APIs are unavailable (previewing the pages in a tab).
export function useChromeStorage(key, fallback) {
  const fallbackRef = useRef(fallback)
  const [value, setValueState] = useState(fallback)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let alive = true

    if (!ext?.storage?.local) {
      setReady(true)
      return () => {
        alive = false
      }
    }

    ext.storage.local
      .get({ [key]: fallbackRef.current })
      .then((stored) => {
        if (!alive) return
        if (stored?.[key] !== undefined) setValueState(stored[key])
        setReady(true)
      })
      .catch(() => {
        if (alive) setReady(true)
      })

    return () => {
      alive = false
    }
  }, [key])

  const setValue = useCallback(
    (next) => {
      setValueState((previous) => {
        const resolved = typeof next === 'function' ? next(previous) : next
        if (ext?.storage?.local) {
          Promise.resolve(ext.storage.local.set({ [key]: resolved })).catch(
            () => {},
          )
        }
        return resolved
      })
    },
    [key],
  )

  return [value, setValue, ready]
}
