// The page head: brand, title and counts, the types filter, the state chip and
// the two actions. Collapse order is the doc's, applied in board.css.
//
// The theme action opens a three-way choice. A plain toggle cannot express
// "follow the system": once it flips to light or dark, there is no way back.

import { useEffect, useRef, useState } from 'react'
import { Icon } from './icons.jsx'
import { THEMES, themeIcon, themeLabel } from './theme.js'

const stateWord = (state) =>
  state === 'stuck' ? 'storage unavailable' : state === 'up' ? 'ready' : 'empty'

function ThemeMenu({ theme, onTheme }) {
  const [open, setOpen] = useState(false)
  const wrapperRef = useRef(null)
  const triggerRef = useRef(null)
  const itemsRef = useRef([])

  const close = (refocus = false) => {
    setOpen(false)
    if (refocus) triggerRef.current?.focus()
  }

  useEffect(() => {
    if (!open) return undefined

    // A click anywhere else dismisses the menu, the way a menuless popover
    // does; Escape closes it and puts focus back on the trigger.
    const onPointerDown = (event) => {
      if (!wrapperRef.current?.contains(event.target)) setOpen(false)
    }
    const onKeyDown = (event) => {
      if (event.key === 'Escape') close(true)
    }

    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  // Opening puts focus on the current choice, so ↑/↓ start from the truth.
  useEffect(() => {
    if (!open) return
    const index = Math.max(0, THEMES.indexOf(theme))
    itemsRef.current[index]?.focus()
  }, [open, theme])

  const choose = (choice) => {
    close(true)
    if (choice !== theme) onTheme(choice)
  }

  const onMenuKeyDown = (event) => {
    const last = THEMES.length - 1
    const index = itemsRef.current.indexOf(document.activeElement)
    let next = null
    if (event.key === 'ArrowDown') next = index >= last ? 0 : index + 1
    else if (event.key === 'ArrowUp') next = index <= 0 ? last : index - 1
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = last
    else if (event.key === 'Tab') close()
    if (next === null) return
    event.preventDefault()
    itemsRef.current[next]?.focus()
  }

  return (
    <div className="theme" ref={wrapperRef}>
      <button
        ref={triggerRef}
        type="button"
        className="icon-btn"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Theme: ${themeLabel(theme)}`}
        title={`Theme: ${themeLabel(theme)}`}
        onClick={() => setOpen((value) => !value)}
      >
        <Icon name={themeIcon(theme)} />
      </button>

      {open && (
        <div className="theme-menu" role="menu" aria-label="Theme" onKeyDown={onMenuKeyDown}>
          {THEMES.map((choice, index) => {
            const checked = choice === theme
            return (
              <button
                key={choice}
                ref={(element) => {
                  itemsRef.current[index] = element
                }}
                type="button"
                role="menuitemradio"
                aria-checked={checked}
                tabIndex={-1}
                className="theme-item"
                data-checked={checked || undefined}
                onClick={() => choose(choice)}
              >
                <Icon name={themeIcon(choice)} />
                <span>{themeLabel(choice)}</span>
                {checked && (
                  <span className="theme-check">
                    <Icon name="check" size={14} />
                  </span>
                )}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

export function Head({
  counts,
  revision,
  state,
  types,
  filter,
  onFilter,
  onRefresh,
  onTheme,
  onSettings,
  selecting = false,
  onSelectMode,
  theme,
  refreshing = false,
  popup = false,
}) {
  const links = counts.links
  const tags = counts.tags

  return (
    <header className="page-head">
      <div className="brand" aria-hidden="true">
        <Icon name="bookmark" />
      </div>
      <div className="titles">
        <h1 className="title">Favoritos</h1>
        {/* The popup keeps the line the 1180 collapse would drop, the way the
            Local Ops popup does, and says what the app is; the counts it would
            have carried already sit in the foot, beside the board. */}
        <p className="subtitle">
          {popup ? 'Tags instead of folders' : `${links} ${links === 1 ? 'link' : 'links'} · ${tags} ${tags === 1 ? 'tag' : 'tags'}`}
        </p>
      </div>

      {types.length > 0 && (
        <label className="types">
          <span className="sr-only">Filter by type</span>
          <select value={filter} onChange={(event) => onFilter(event.target.value)}>
            <option value="all">All types</option>
            {types.map((type) => (
              <option key={type.key} value={type.key}>
                {type.name}
              </option>
            ))}
          </select>
        </label>
      )}

      <div className="host">
        <span className="dot" data-state={state} aria-hidden="true" />
        <span className="sr-only">{stateWord(state)}. </span>
        <span>
          local · rev {revision}
        </span>
      </div>

      <div className="actions">
        <button
          type="button"
          className="icon-btn"
          data-active={selecting || undefined}
          aria-pressed={selecting}
          onClick={onSelectMode}
          aria-label={selecting ? 'Leave selection mode' : 'Select links to tag'}
          title={selecting ? 'Leave selection mode' : 'Select links to tag'}
        >
          <Icon name="select" />
        </button>
        <button
          type="button"
          className="icon-btn"
          onClick={onRefresh}
          disabled={refreshing}
          aria-label="Refresh the board"
          title="Refresh"
        >
          <Icon name="refresh" />
        </button>
        <ThemeMenu theme={theme} onTheme={onTheme} />
        <button
          type="button"
          className="icon-btn"
          onClick={onSettings}
          aria-label="Open settings"
          title="Settings"
        >
          <Icon name="settings" />
        </button>
      </div>
    </header>
  )
}
