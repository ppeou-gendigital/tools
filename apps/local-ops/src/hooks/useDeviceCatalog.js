import { useCallback, useEffect, useState } from 'react'
import { loadCatalog } from '../lib/devices/client.js'

export function useDeviceCatalog() {
  const [catalog, setCatalog] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [warnings, setWarnings] = useState([])

  const reload = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const next = await loadCatalog()
      setCatalog(next)
      setWarnings(next.errors)
    } catch (err) {
      setError(err.message || 'Could not load devices.json.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    reload()
  }, [reload])

  return { catalog, loading, error, warnings, reload }
}
