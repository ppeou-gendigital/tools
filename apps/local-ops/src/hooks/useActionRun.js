import { useEffect, useState } from 'react'
import { useJob } from './useOps.js'

// One open action: its form, the run it started, and the run that was already
// in flight when the drawer opened. State polls every couple of seconds, so a
// page reload (or a second window) reattaches to the same job instead of
// showing an empty log.
export function useActionRun({ action, client, state, refresh }) {
  const [active, setActive] = useState(null)
  const [fieldErrors, setFieldErrors] = useState(null)
  const [runError, setRunError] = useState(null)
  const [starting, setStarting] = useState(false)

  useEffect(() => {
    if (active || !state?.jobs?.length) return
    const mine = state.jobs.filter((entry) => entry.actionId === action.id)
    const running = mine.find((entry) => entry.status === 'running')
    const latest = running ?? mine[0]
    if (latest) setActive({ id: latest.id, live: latest.status === 'running' })
  }, [state, action.id, active])

  const { job, error } = useJob(client, active?.id ?? null, { live: active?.live ?? false })

  async function run(values) {
    setStarting(true)
    setFieldErrors(null)
    setRunError(null)
    try {
      const result = await client.run(action.id, values)
      setActive({ id: result.job.id, live: true })
    } catch (err) {
      if (err.status === 400 && err.details?.errors) setFieldErrors(err.details.errors)
      else setRunError(err.message)
    } finally {
      setStarting(false)
      refresh?.()
    }
  }

  async function cancel(id) {
    try {
      await client.cancel(id)
    } catch (err) {
      setRunError(err.message)
    }
  }

  return { job, error, starting, fieldErrors, runError, run, cancel }
}
