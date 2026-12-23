import { useEffect } from 'react'
import { discoverServer } from '../lib/connection.js'

// With nothing paired, look for a server on the usual ports and use it. The
// probe needs no token, and the server trusts extension origins, so a fresh
// install connects with nothing to paste.
export function useAutoConnection(connection, ready, setConnection) {
  useEffect(() => {
    // `undefined` means this key was never written (a fresh install).
    // `null` means the user pressed Forget, and that decision is respected.
    if (!ready || connection !== undefined) return undefined
    let alive = true
    void discoverServer().then((baseUrl) => {
      if (alive && baseUrl) setConnection({ baseUrl, token: '' })
    })
    return () => {
      alive = false
    }
  }, [connection, ready, setConnection])
}
