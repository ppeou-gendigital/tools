import { useEffect } from 'react'
import { IconAlertTriangle, IconCheck, IconInfoCircle, IconX } from '@tabler/icons-react'

const ICONS = {
  success: IconCheck,
  error: IconAlertTriangle,
  warning: IconAlertTriangle,
  info: IconInfoCircle,
  neutral: IconInfoCircle,
}

export function Toast({ toast, onDismiss }) {
  useEffect(() => {
    if (!toast) return undefined
    const timer = setTimeout(onDismiss, toast.duration ?? 4200)
    return () => clearTimeout(timer)
  }, [toast, onDismiss])

  if (!toast) return null
  const Icon = ICONS[toast.tone] ?? ICONS.info
  return (
    <div className={`toast tone-${toast.tone ?? 'neutral'}`} role="status">
      <Icon size={16} className="toast-icon" />
      <div className="toast-body">
        <span>{toast.message}</span>
        {toast.detail ? <small>{toast.detail}</small> : null}
      </div>
      {toast.action ? (
        <button className="toast-action" onClick={toast.action.run}>
          {toast.action.label}
        </button>
      ) : null}
      <button className="icon-btn small" onClick={onDismiss} aria-label="Dismiss">
        <IconX size={14} />
      </button>
    </div>
  )
}

export function JobStrip({ job }) {
  if (!job) return null
  return (
    <div className="job-strip" role="status">
      <span className="spinner" aria-hidden="true" />
      <span>{job.label}</span>
      {job.detail ? <span className="job-detail">{job.detail}</span> : null}
      {job.onCancel ? (
        <button className="job-cancel" onClick={job.onCancel}>
          Cancel
        </button>
      ) : null}
    </div>
  )
}
