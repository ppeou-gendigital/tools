// The row menu: the things that act on one link rather than opening it. It is
// a sibling of the row button, not a child — a button cannot hold one — and
// sits in the row's bottom-right corner.
//
// Keyboard follows the theme menu: the trigger opens with focus on the first
// item, arrows and Home/End move, Escape closes and returns focus.

import { useEffect, useRef, useState } from 'react'
import { Icon } from './icons.jsx'

export function RowMenu({ row, onRename, onEditTags, onDelete }) {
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

    const onPointerDown = (event) => {
      if (!wrapperRef.current?.contains(event.target)) setOpen(false)
    }
    const onKeyDown = (event) => {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      close(true)
    }

    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    itemsRef.current[0]?.focus()
  }, [open])

  const onMenuKeyDown = (event) => {
    const last = itemsRef.current.length - 1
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

  const choose = (action) => {
    setOpen(false)
    action(row)
  }

  return (
    <div className="row-menu-wrap" ref={wrapperRef}>
      <button
        ref={triggerRef}
        type="button"
        className="row-menu-btn"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`More actions for ${row.name}`}
        title="More actions"
        onClick={() => setOpen((value) => !value)}
      >
        <Icon name="more" size={15} />
      </button>

      {open && (
        <div
          className="row-menu"
          role="menu"
          aria-label={`Actions for ${row.name}`}
          onKeyDown={onMenuKeyDown}
        >
          <button
            ref={(element) => {
              itemsRef.current[0] = element
            }}
            type="button"
            role="menuitem"
            tabIndex={-1}
            className="row-menu-item"
            onClick={() => choose(onRename)}
          >
            <Icon name="pencil" size={14} />
            <span>Rename…</span>
          </button>
          <button
            ref={(element) => {
              itemsRef.current[1] = element
            }}
            type="button"
            role="menuitem"
            tabIndex={-1}
            className="row-menu-item"
            onClick={() => choose(onEditTags)}
          >
            <Icon name="tag" size={14} />
            <span>Edit tags…</span>
          </button>
          <button
            ref={(element) => {
              itemsRef.current[2] = element
            }}
            type="button"
            role="menuitem"
            tabIndex={-1}
            className="row-menu-item"
            data-danger=""
            onClick={() => choose(onDelete)}
          >
            <Icon name="trash" size={14} />
            <span>Delete link</span>
          </button>
        </div>
      )}
    </div>
  )
}
