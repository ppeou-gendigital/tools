// The row menu: the things that act on one link rather than opening it. It is
// a sibling of the row button, not a child — a button cannot hold one — and
// sits in the row's bottom-right corner.
//
// The pin section is built from the groups every render, because a toggle has
// to show its new check while the menu stays open. Keyboard follows the theme
// menu: the trigger opens with focus on the first item, arrows and Home/End
// move, Escape closes and returns focus.

import { useEffect, useRef, useState } from 'react'
import { Icon } from './icons.jsx'

export function RowMenu({
  row,
  groups = [],
  pinnedGroupIds = [],
  onTogglePin,
  onManagePins,
  onRename,
  onDelete,
}) {
  const [open, setOpen] = useState(false)
  const [placement, setPlacement] = useState({ up: true, maxHeight: 360 })
  const wrapperRef = useRef(null)
  const triggerRef = useRef(null)
  const itemsRef = useRef([])

  const close = (refocus = false) => {
    setOpen(false)
    if (refocus) triggerRef.current?.focus()
  }

  // The menu is taller than the old two-item one, so it opens toward the side
  // of the scrolling list with more room and never grows past that edge.
  const openMenu = () => {
    const trigger = triggerRef.current
    if (!trigger) {
      setOpen(true)
      return
    }
    const rect = trigger.getBoundingClientRect()
    const scroller = trigger.closest('.all-scroll')
    const bounds = scroller?.getBoundingClientRect()
    const top = bounds ? bounds.top : 0
    const bottom = bounds ? bounds.bottom : window.innerHeight
    const spaceUp = Math.max(0, rect.top - top - 10)
    const spaceDown = Math.max(0, bottom - rect.bottom - 10)
    const up = spaceUp > spaceDown
    setPlacement({
      up,
      maxHeight: Math.max(140, Math.min(360, up ? spaceUp : spaceDown)),
    })
    setOpen(true)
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
    const buttons = itemsRef.current.filter(Boolean)
    const last = buttons.length - 1
    const index = buttons.indexOf(document.activeElement)
    let next = null
    if (event.key === 'ArrowDown') next = index >= last ? 0 : index + 1
    else if (event.key === 'ArrowUp') next = index <= 0 ? last : index - 1
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = last
    else if (event.key === 'Tab') close()
    if (next === null) return
    event.preventDefault()
    buttons[next]?.focus()
  }

  // A list of headings, separators and actions; only actions take a tab stop
  // and a ref, so the arrow keys never land on a label.
  const items = []
  let actions = 0
  const addAction = (item) => {
    items.push({ ...item, kind: 'action', index: actions })
    actions += 1
  }

  addAction({
    key: 'rename',
    label: 'Rename…',
    icon: 'pencil',
    run: () => onRename(row),
  })

  items.push({ kind: 'sep', key: 'pin-sep' })
  if (groups.length > 0) {
    items.push({ kind: 'heading', key: 'pin-head', label: 'Pin to' })
    for (const group of groups) {
      const checked = pinnedGroupIds.includes(group.id)
      addAction({
        key: `pin-${group.id}`,
        label: group.name,
        icon: checked ? 'check' : 'plus',
        checked,
        keepOpen: true,
        run: () => onTogglePin?.(group.id),
      })
    }
    addAction({
      key: 'manage',
      label: 'Manage groups…',
      icon: 'settings',
      run: () => onManagePins?.(),
    })
  } else {
    addAction({
      key: 'manage',
      label: 'Pin groups…',
      icon: 'settings',
      run: () => onManagePins?.(),
    })
  }

  items.push({ kind: 'sep', key: 'delete-sep' })
  addAction({
    key: 'delete',
    label: 'Delete link',
    icon: 'trash',
    danger: true,
    run: () => onDelete(row),
  })

  const runItem = (item) => {
    item.run()
    if (!item.keepOpen) setOpen(false)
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
        onClick={() => (open ? setOpen(false) : openMenu())}
      >
        <Icon name="more" size={15} />
      </button>

      {open && (
        <div
          className="row-menu"
          role="menu"
          aria-label={`Actions for ${row.name}`}
          data-place={placement.up ? 'up' : 'down'}
          style={{ maxHeight: `${placement.maxHeight}px` }}
          onKeyDown={onMenuKeyDown}
        >
          {items.map((item) => {
            if (item.kind === 'sep') {
              return <div key={item.key} className="row-menu-sep" role="separator" />
            }
            if (item.kind === 'heading') {
              return (
                <p key={item.key} className="row-menu-head" role="presentation">
                  {item.label}
                </p>
              )
            }

            return (
              <button
                key={item.key}
                ref={(element) => {
                  itemsRef.current[item.index] = element
                }}
                type="button"
                role={item.checked === undefined ? 'menuitem' : 'menuitemcheckbox'}
                aria-checked={item.checked === undefined ? undefined : item.checked}
                tabIndex={-1}
                className="row-menu-item"
                data-danger={item.danger || undefined}
                onClick={() => runItem(item)}
              >
                <Icon name={item.icon} size={14} />
                <span>{item.label}</span>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
