import { Divider, Drawer } from '@mantine/core'
import { ActionForm } from './ActionForm.jsx'
import { JobLog } from './JobLog.jsx'
import { useActionRun } from '../hooks/useActionRun.js'

// The board stays tile-only; a tap opens this drawer with the action's form on
// top and its live output underneath. The drawer is keyed by action id, so
// switching tiles never leaks the previous action's values or log.
export function ActionDrawer({ action, client, state, refresh, now, onClose }) {
  const { job, error, starting, fieldErrors, runError, run, cancel } = useActionRun({
    action,
    client,
    state,
    refresh,
  })

  return (
    <Drawer
      opened
      onClose={onClose}
      position="right"
      size="lg"
      padding="md"
      title={action.label}
      className="action-drawer"
    >
      <ActionForm
        action={action}
        running={starting}
        fieldErrors={fieldErrors}
        error={runError}
        onRun={run}
      />
      <Divider my="sm" />
      <JobLog
        job={job}
        error={error}
        now={now}
        onCancel={cancel}
        hint="Run this action to see its output stream here."
      />
    </Drawer>
  )
}
