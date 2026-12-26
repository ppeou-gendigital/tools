import { useEffect, useRef, useState } from 'react'
import { IconX } from '@tabler/icons-react'

export function Modal({ title, subtitle, onClose, children, footer, width = 540, className = '' }) {
  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.stopPropagation()
        onClose?.()
      }
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [onClose])

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose?.()
      }}
    >
      <div className={`modal ${className}`} style={{ width }} role="dialog" aria-modal="true" aria-label={title}>
        <header className="modal-head">
          <div>
            <h2>{title}</h2>
            {subtitle ? <p>{subtitle}</p> : null}
          </div>
          <button className="icon-btn" onClick={onClose} title="Close" aria-label="Close">
            <IconX size={16} />
          </button>
        </header>
        <div className="modal-body">{children}</div>
        {footer ? <footer className="modal-foot">{footer}</footer> : null}
      </div>
    </div>
  )
}

export function PromptDialog({
  title,
  label,
  initialValue = '',
  placeholder = '',
  confirmLabel = 'OK',
  multiline = false,
  hint,
  onSubmit,
  onCancel,
}) {
  const [value, setValue] = useState(initialValue)
  const inputRef = useRef(null)

  useEffect(() => {
    const timer = setTimeout(() => {
      inputRef.current?.focus()
      inputRef.current?.select?.()
    }, 20)
    return () => clearTimeout(timer)
  }, [])

  const submit = (event) => {
    event?.preventDefault()
    const trimmed = multiline ? value : value.trim()
    if (!trimmed) return
    onSubmit(trimmed)
  }

  return (
    <Modal
      title={title}
      onClose={onCancel}
      width={480}
      footer={
        <>
          <button className="btn ghost" onClick={onCancel}>
            Cancel
          </button>
          <button className="btn primary" onClick={submit} disabled={!value.trim()}>
            {confirmLabel}
          </button>
        </>
      }
    >
      <form onSubmit={submit} className="form">
        {label ? <label htmlFor="prompt-input">{label}</label> : null}
        {multiline ? (
          <textarea
            id="prompt-input"
            ref={inputRef}
            rows={7}
            value={value}
            placeholder={placeholder}
            onChange={(event) => setValue(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) submit(event)
            }}
          />
        ) : (
          <input
            id="prompt-input"
            ref={inputRef}
            value={value}
            placeholder={placeholder}
            onChange={(event) => setValue(event.target.value)}
          />
        )}
        {hint ? <p className="form-hint">{hint}</p> : null}
      </form>
    </Modal>
  )
}

export function ConfirmDialog({
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'primary',
  onConfirm,
  onCancel,
  children,
}) {
  return (
    <Modal
      title={title}
      onClose={onCancel}
      width={500}
      footer={
        <>
          <button className="btn ghost" onClick={onCancel}>
            {cancelLabel}
          </button>
          <button className={`btn ${tone}`} onClick={onConfirm}>
            {confirmLabel}
          </button>
        </>
      }
    >
      {message ? <p className="dialog-message">{message}</p> : null}
      {children}
    </Modal>
  )
}

export function OpenUrlDialog({ initialValue = '', onSubmit, onCancel, task = 'open' }) {
  const [value, setValue] = useState(initialValue)
  return (
    <Modal
      title={task === 'compare' ? 'Compare with a URL' : 'Open a URL'}
      subtitle="Raw file addresses work best. GitHub and GitLab blob links are rewritten automatically."
      onClose={onCancel}
      width={560}
      footer={
        <>
          <button className="btn ghost" onClick={onCancel}>
            Cancel
          </button>
          <button className="btn primary" disabled={!value.trim()} onClick={() => onSubmit(value.trim())}>
            {task === 'compare' ? 'Fetch' : 'Open'}
          </button>
        </>
      }
    >
      <form
        className="form"
        onSubmit={(event) => {
          event.preventDefault()
          if (value.trim()) onSubmit(value.trim())
        }}
      >
        <label htmlFor="url-input">Address</label>
        <input
          id="url-input"
          autoFocus
          value={value}
          placeholder="https://raw.githubusercontent.com/owner/repo/main/README.md"
          onChange={(event) => setValue(event.target.value)}
        />
      </form>
    </Modal>
  )
}
