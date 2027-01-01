// The jump bar over All links: one box for a ticket number, a pull request
// number or a repo name. The chip in front is the only state that decides
// what a bare number means, and it is always visible; the other reading of
// the same number stays one ArrowDown away.
//
// Pure work lives in jump.js. This file only owns the field, the keyboard and
// the two panels.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { JIRA_MODE, modeForRepo, repoOfMode, resolveJump } from './jump.js'
import { Icon } from './icons.jsx'

const KIND_ICON = {
  jira: 'ticket',
  pr: 'pr',
  pulls: 'branch',
  repo: 'code',
  url: 'external',
}

const isMac = () =>
  typeof navigator !== 'undefined' && /mac/i.test(navigator.platform || navigator.userAgent)

// The mode menu lists Jira first, then every configured repo, then the door to
// Settings. `manage` is not a mode: it is a plain action at the end.
function modeItems(config) {
  const items = [
    {
      mode: JIRA_MODE,
      icon: 'ticket',
      label: 'Jira',
      detail: config.jira.project,
    },
  ]
  for (const repo of config.github.repos) {
    items.push({
      mode: modeForRepo(repo),
      icon: 'pr',
      label: repo,
      detail: 'Pull requests',
    })
  }
  return items
}

// A repo row's second door keeps the row's identity but changes where it
// goes: the pull-request list is a `pulls` jump, not a repo jump.
function actionTarget(candidate, action) {
  if (action.key === 'pulls') {
    return {
      ...candidate,
      kind: 'pulls',
      label: `${candidate.repo} · pull requests`,
      url: action.url,
    }
  }
  return { ...candidate, kind: 'repo', url: action.url }
}

export function JumpBar({
  config,
  mode,
  lastRepo,
  recent = [],
  autoFocus = false,
  focusSignal = 0,
  onMode,
  onJump,
  onManage,
}) {
  const [text, setText] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const [menuOpen, setMenuOpen] = useState(false)
  const inputRef = useRef(null)
  const rootRef = useRef(null)
  const panelRef = useRef(null)
  const menuButtonRef = useRef(null)
  const menuItemRefs = useRef([])
  const rowRefs = useRef([])

  const resolved = useMemo(
    () => resolveJump(text, { config, mode, lastRepo }),
    [text, config, mode, lastRepo],
  )
  const choices = useMemo(() => modeItems(config), [config])

  const trimmed = text.trim()
  const activeRepo = repoOfMode(mode)
  const items = trimmed ? resolved.candidates : recent
  const showPanel =
    open && (items.length > 0 || Boolean(trimmed && resolved.hint))

  // The cursor is ready the moment the popup opens: the shortcut's whole point
  // is paste, Enter. A full tab keeps focus where it was.
  useEffect(() => {
    if (autoFocus) inputRef.current?.focus()
  }, [autoFocus])

  // ⌘K from anywhere on the page: switch to the list (if needed) and land in
  // the box. The signal is a counter so the second press works too.
  useEffect(() => {
    if (!focusSignal) return
    inputRef.current?.focus()
    inputRef.current?.select()
  }, [focusSignal])

  // A new reading of the text starts at the top candidate, the one Enter takes.
  useEffect(() => {
    setActive(0)
  }, [text, mode, recent])

  // Keep the highlighted row inside the panel when the list is longer than it.
  // Scrolling the panel itself (rather than scrollIntoView) keeps a long list
  // from dragging the page with it.
  useEffect(() => {
    if (!showPanel) return
    const panel = panelRef.current
    const row = rowRefs.current[active]
    if (!panel || !row) return
    if (row.offsetTop < panel.scrollTop) {
      panel.scrollTop = row.offsetTop
    } else if (row.offsetTop + row.offsetHeight > panel.scrollTop + panel.clientHeight) {
      panel.scrollTop = row.offsetTop + row.offsetHeight - panel.clientHeight
    }
  }, [active, showPanel])

  const closeAll = useCallback(() => {
    setOpen(false)
    setMenuOpen(false)
  }, [])

  useEffect(() => {
    if (!open && !menuOpen) return undefined
    const onPointerDown = (event) => {
      if (!rootRef.current?.contains(event.target)) closeAll()
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [open, menuOpen, closeAll])

  // Opening the menu puts focus on the current choice, so arrows start from
  // the truth rather than from the top.
  useEffect(() => {
    if (!menuOpen) return
    const index = Math.max(
      0,
      choices.findIndex((item) => item.mode === mode),
    )
    menuItemRefs.current[index]?.focus()
  }, [menuOpen, mode, choices])

  const perform = useCallback(
    (candidate) => {
      if (!candidate) return
      onJump(candidate)
      setText('')
      setOpen(false)
      setActive(0)
      inputRef.current?.focus()
    },
    [onJump],
  )

  const chooseMode = (next) => {
    setMenuOpen(false)
    if (next !== mode) onMode(next)
    menuButtonRef.current?.focus()
  }

  const onMenuKeyDown = (event) => {
    const buttons = menuItemRefs.current.filter(Boolean)
    const index = buttons.indexOf(document.activeElement)
    const last = buttons.length - 1
    let next = null

    if (event.key === 'ArrowDown') next = index >= last ? 0 : index + 1
    else if (event.key === 'ArrowUp') next = index <= 0 ? last : index - 1
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = last
    else if (event.key === 'Escape') {
      event.stopPropagation()
      setMenuOpen(false)
      menuButtonRef.current?.focus()
      return
    } else if (event.key === 'Tab') {
      setMenuOpen(false)
      return
    }

    if (next === null) return
    event.preventDefault()
    buttons[next]?.focus()
  }

  const onKeyDown = (event) => {
    const count = items.length

    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (count === 0) {
        setOpen(true)
        return
      }
      if (!open) {
        setOpen(true)
        setActive(0)
        return
      }
      const delta = event.key === 'ArrowDown' ? 1 : -1
      setActive((current) => (current + delta + count) % count)
      return
    }

    if (event.key === 'Enter') {
      if (!trimmed) return
      event.preventDefault()
      perform(items[active] ?? items[0])
      return
    }

    if (event.key === 'Escape') {
      if (open) {
        event.preventDefault()
        setOpen(false)
        return
      }
      if (text) {
        event.preventDefault()
        setText('')
      }
    }
  }

  const placeholder = activeRepo
    ? `PR number, ${activeRepo}#103, or a repo`
    : `Ticket ${config.jira.project}-117636, #103, or a repo`
  const shortcut = isMac() ? '⌘K' : 'Ctrl K'

  return (
    <div className="jump-bar" ref={rootRef}>
      <div className="jump-mode-wrap">
        <button
          ref={menuButtonRef}
          type="button"
          className="jump-mode"
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          aria-label={`Numbers open ${activeRepo ? `${activeRepo} pull requests` : 'Jira tickets'}`}
          title={`Numbers open ${activeRepo ? `${activeRepo} pull requests` : 'Jira tickets'} — change`}
          onClick={() => {
            if (!menuOpen) setOpen(false)
            setMenuOpen(!menuOpen)
          }}
        >
          <Icon name={activeRepo ? 'pr' : 'ticket'} size={14} />
          <span className="jump-mode-label">{activeRepo ?? 'Jira'}</span>
          <Icon name="down" size={12} />
        </button>

        {menuOpen && (
          <div
            className="jump-menu"
            role="menu"
            aria-label="What a number opens"
            onKeyDown={onMenuKeyDown}
          >
            <p className="jump-menu-head">A number opens</p>
            {choices.map((item, index) => {
              const checked = item.mode === mode
              return (
                <button
                  key={item.mode}
                  ref={(element) => {
                    menuItemRefs.current[index] = element
                  }}
                  type="button"
                  role="menuitemradio"
                  aria-checked={checked}
                  tabIndex={-1}
                  className="jump-menu-item"
                  data-checked={checked || undefined}
                  onClick={() => chooseMode(item.mode)}
                >
                  <Icon name={item.icon} size={14} />
                  <span className="jump-menu-text">
                    <span>{item.label}</span>
                    <small>{item.detail}</small>
                  </span>
                  {checked && <Icon name="check" size={13} />}
                </button>
              )
            })}
            <div className="jump-menu-sep" role="separator" />
            <button
              ref={(element) => {
                menuItemRefs.current[choices.length] = element
              }}
              type="button"
              role="menuitem"
              tabIndex={-1}
              className="jump-menu-item jump-menu-manage"
              onClick={() => {
                setMenuOpen(false)
                onManage?.()
              }}
            >
              <Icon name="settings" size={14} />
              <span className="jump-menu-text">
                <span>Manage repos…</span>
                <small>Settings · Jump</small>
              </span>
            </button>
          </div>
        )}
      </div>

      <label className="jump-box">
        <span className="sr-only">Jump to a ticket, pull request or repository</span>
        <Icon name="search" size={14} />
        <input
          ref={inputRef}
          type="text"
          value={text}
          placeholder={placeholder}
          spellCheck={false}
          autoComplete="off"
          aria-expanded={showPanel}
          aria-controls="jump-panel"
          onChange={(event) => {
            const value = event.target.value
            setText(value)
            setOpen(value.trim() !== '' || recent.length > 0)
          }}
          onFocus={() => {
            setMenuOpen(false)
            if (trimmed) setOpen(true)
          }}
          onKeyDown={onKeyDown}
        />
        <span className="jump-hint" aria-hidden="true">
          <kbd>{shortcut}</kbd>
        </span>
      </label>

      {showPanel && (
        <div className="jump-panel" id="jump-panel" ref={panelRef}>
          {trimmed === '' && <p className="jump-heading">Recent</p>}

          {items.length === 0 && trimmed !== '' && (
            <p className="jump-empty">{resolved.hint ?? 'No match.'}</p>
          )}

          {items.map((candidate, index) => (
            <div
              key={`${candidate.kind}:${candidate.url}`}
              ref={(element) => {
                rowRefs.current[index] = element
              }}
              className="jump-row"
              data-active={index === active || undefined}
              onMouseEnter={() => setActive(index)}
            >
              <button
                type="button"
                className="jump-pick"
                onClick={() => perform(candidate)}
              >
                <span className="jump-mark">
                  <Icon name={KIND_ICON[candidate.kind] ?? 'external'} size={15} />
                </span>
                <span className="jump-text">
                  <span className="jump-label">{candidate.label}</span>
                  <span className="jump-detail">{candidate.detail}</span>
                </span>
              </button>

              {candidate.actions?.length > 0 && (
                <span className="jump-actions">
                  {candidate.actions.map((action) => (
                    <button
                      key={action.key}
                      type="button"
                      className="jump-action"
                      onClick={() => perform(actionTarget(candidate, action))}
                    >
                      {action.label}
                    </button>
                  ))}
                </span>
              )}

              {index === active && (
                <kbd className="jump-enter" aria-hidden="true">
                  ↵
                </kbd>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
