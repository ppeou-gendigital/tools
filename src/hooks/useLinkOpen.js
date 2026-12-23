import { useState } from 'react'

// A link is one request: the server hands the URL to the browser the tile
// names. The tile only has to know which link is in flight and why the last
// one failed; the server owns whether the browser could take it.
export function useLinkOpen(client) {
  const [pending, setPending] = useState(null)
  const [error, setError] = useState(null)

  async function open(link) {
    if (!client || !link || pending) return
    setPending(link.id)
    setError(null)
    try {
      await client.openLink(link.href, link.app)
    } catch (err) {
      setError(`${link.label ?? link.href}: ${err.message}`)
    } finally {
      setPending(null)
    }
  }

  return { open, pending, error, clearError: () => setError(null) }
}
