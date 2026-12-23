import { useEffect, useMemo, useState } from 'react'
import { createClient, streamJob } from '../lib/api.js'

export function useOpsClient(connection) {
  const { baseUrl, token } = connection ?? {}
  // A discovered server has a base URL and no token; only the base is required.
  return useMemo(
    () => (baseUrl ? createClient({ baseUrl, token: token ?? '' }) : null),
    [baseUrl, token],
  )
}

export function useOpsState(client, intervalMs = 2000) {
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(Boolean(client))
  const [revision, setRevision] = useState(0)

  useEffect(() => {
    if (!client) {
      setData(null)
      setError(null)
      setLoading(false)
      return undefined
    }

    let alive = true
    let timer = null
    setLoading(true)

    async function tick() {
      try {
        const next = await client.state()
        if (!alive) return
        setData(next)
        setError(null)
      } catch (err) {
        if (!alive) return
        setError(err)
      } finally {
        if (!alive) return
        setLoading(false)
        timer = setTimeout(tick, intervalMs)
      }
    }

    tick()

    return () => {
      alive = false
      if (timer) clearTimeout(timer)
    }
  }, [client, intervalMs, revision])

  return { data, error, loading, refresh: () => setRevision((value) => value + 1) }
}

export function useJob(client, id, { live = true } = {}) {
  const [job, setJob] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    if (!client || !id) {
      setJob(null)
      setError(null)
      return undefined
    }

    let alive = true
    const controller = new AbortController()
    setJob(null)
    setError(null)

    if (!live) {
      client
        .job(id)
        .then((next) => alive && setJob(next))
        .catch((err) => alive && setError(err))
      return () => {
        alive = false
      }
    }

    streamJob({
      baseUrl: client.baseUrl,
      token: client.token,
      id,
      signal: controller.signal,
      onSnapshot: (snapshot) => {
        if (alive) setJob(snapshot)
      },
      onLines: (lines) => {
        if (!alive) return
        setJob((previous) =>
          previous ? { ...previous, lines: [...previous.lines, ...lines] } : previous,
        )
      },
      onStatus: (status) => {
        if (!alive) return
        setJob((previous) => (previous ? { ...previous, ...status } : previous))
      },
    }).catch((err) => {
      if (alive && err.name !== 'AbortError') setError(err)
    })

    return () => {
      alive = false
      controller.abort()
    }
  }, [client, id, live])

  return { job, error }
}

// Re-renders once a second so elapsed times stay honest without a state update
// per line of output.
export function useTicker(intervalMs = 1000) {
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), intervalMs)
    return () => clearInterval(timer)
  }, [intervalMs])

  return now
}
