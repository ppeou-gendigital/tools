import { useState } from 'react'

// Opening a folder in an app is one request. The tile only has to know which
// project is in flight and why the last one failed; whether the folder and the
// opener exist is the server's call, so its message is the one shown.
export function useProjectOpen(client) {
  const [pending, setPending] = useState(null)
  const [error, setError] = useState(null)

  async function open(project) {
    if (!client || !project || pending) return
    setPending(project.id)
    setError(null)
    try {
      await client.openProject(project.id, project.opener)
    } catch (err) {
      setError(`${project.label ?? project.path}: ${err.message}`)
    } finally {
      setPending(null)
    }
  }

  return { open, pending, error, clearError: () => setError(null) }
}
