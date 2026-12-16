import { useState } from 'react'

// Shared launcher verbs for the Actions rows and the Services tiles. Both must
// agree on which ops need a confirm, and a busy row in one place should look
// busy in the other, so the state lives in one small hook.
export function useLauncherActions(client, refresh) {
  const [pending, setPending] = useState({})
  const [confirm, setConfirm] = useState(null)
  const [error, setError] = useState(null)

  async function run(launcher, op) {
    setPending((previous) => ({ ...previous, [launcher.id]: op }))
    setError(null)
    try {
      await client.launcherOp(launcher.id, op)
    } catch (err) {
      setError(`${launcher.label}: ${err.message}`)
    } finally {
      // Let the refresh land before dropping the busy label, so the tile does
      // not flash its old state for a frame after a relaunch.
      window.setTimeout(() => {
        setPending((previous) => {
          const next = { ...previous }
          delete next[launcher.id]
          return next
        })
      }, 400)
      refresh?.()
    }
  }

  function ask(launcher, op) {
    setConfirm({ launcher, op })
  }

  function confirmAndRun() {
    if (!confirm) return
    const { launcher, op } = confirm
    setConfirm(null)
    run(launcher, op)
  }

  return {
    pending,
    confirm,
    error,
    run,
    ask,
    closeConfirm: () => setConfirm(null),
    confirmAndRun,
  }
}
