import { useCallback, useEffect, useRef, useState } from 'react'

// Projects are pull-based like Monitor: one scan when the view mounts, and a
// manual refresh afterwards. There is no timer — a folder scan shells out to
// git and should only happen when the reader asks for it.
export function useProjects(client) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  const clientRef = useRef(client)
  const generation = useRef(0)

  useEffect(() => {
    clientRef.current = client
    generation.current += 1
    setData(null)
    setError(null)
    setLoading(false)
  }, [client])

  const load = useCallback(async ({ fresh = false } = {}) => {
    const target = clientRef.current
    if (!target) return
    const run = generation.current
    setLoading(true)

    try {
      const payload = await target.projects({ fresh })
      if (run !== generation.current) return
      setData(payload)
      setError(null)
    } catch (nextError) {
      if (run !== generation.current) return
      setError(nextError)
    } finally {
      if (run === generation.current) setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!client) return
    load()
  }, [client, load])

  return {
    data,
    loading,
    error,
    refresh: () => load({ fresh: true }),
  }
}
