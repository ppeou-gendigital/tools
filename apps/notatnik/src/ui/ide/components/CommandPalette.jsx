import { useEffect, useMemo, useRef, useState } from 'react'
import { fuzzyFilter } from '../../../lib/fuzzy.js'

export function CommandPalette({ mode, items, loading, placeholder, onPick, onClose }) {
  const [query, setQuery] = useState('')
  const [cursor, setCursor] = useState(0)
  const listRef = useRef(null)
  const filtered = useMemo(() => fuzzyFilter(query, items, 'label'), [query, items])

  useEffect(() => setCursor(0), [query])

  useEffect(() => {
    const active = listRef.current?.querySelector('[data-active="true"]')
    active?.scrollIntoView({ block: 'nearest' })
  }, [cursor])

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  const run = (item) => {
    if (!item) return
    onPick(item)
  }

  return (
    <div className="palette-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className="palette" role="dialog" aria-modal="true" aria-label="Command palette">
        <input
          autoFocus
          className="palette-input"
          name="palette-query"
          value={query}
          placeholder={placeholder ?? (mode === 'files' ? 'Go to file…' : 'Run a command…')}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'ArrowDown') {
              event.preventDefault()
              setCursor((value) => Math.min(filtered.length - 1, value + 1))
            } else if (event.key === 'ArrowUp') {
              event.preventDefault()
              setCursor((value) => Math.max(0, value - 1))
            } else if (event.key === 'Enter') {
              event.preventDefault()
              run(filtered[cursor])
            }
          }}
        />
        <div className="palette-list" ref={listRef}>
          {loading ? (
            <div className="palette-empty">
              <span className="spinner" /> Scanning workspace…
            </div>
          ) : filtered.length === 0 ? (
            <div className="palette-empty">No matches</div>
          ) : (
            filtered.slice(0, 200).map((item, index) => (
              <button
                key={item.id ?? `${item.label}-${index}`}
                className="palette-row"
                data-active={index === cursor}
                onMouseEnter={() => setCursor(index)}
                onClick={() => run(item)}
              >
                <span className={`palette-kind kind-${item.kind ?? 'command'}`}>{item.badge ?? ''}</span>
                <span className="palette-label">{item.label}</span>
                {item.detail ? <span className="palette-detail">{item.detail}</span> : null}
                {item.shortcut ? <kbd>{item.shortcut}</kbd> : null}
              </button>
            ))
          )}
        </div>
        <footer className="palette-foot">
          <span>↑↓ select</span>
          <span>↵ open</span>
          <span>esc close</span>
        </footer>
      </div>
    </div>
  )
}
