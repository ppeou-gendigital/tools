// The Frequent rail under the jump bar: every group in one horizontal strip,
// each group a sticky label over its 20px favicons. The strip is the fast path,
// not the manager: groups and pins are edited in Settings and in a link's row
// menu, and this file only draws what those wrote.
//
// Scroll is part of the reading position, not of the data: the offset is
// remembered per browser (one rail, one number) and restored before paint when
// the popup opens again.

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { fadeState } from './engine.js'
import { Favicon } from './Favicon.jsx'
import { Icon } from './icons.jsx'
import { clampScroll } from './pins.js'

const SAVE_DELAY = 140
const TIP_WIDTH = 260

export function PinsStrip({ groups, scroll = 0, onScroll, onOpen, onManage }) {
  const railRef = useRef(null)
  const saveTimer = useRef(0)
  const restored = useRef(false)
  const [fade, setFade] = useState('none')
  const [tip, setTip] = useState(null)

  // A group edit changes the content under the offset; the signature is what
  // tells a clamp to run without resetting the position to the saved one.
  const signature = groups
    .map((group) => `${group.id}:${group.links.map((row) => row.id).join(',')}`)
    .join('|')

  const refreshFade = useCallback(() => {
    const rail = railRef.current
    if (!rail) return
    const next = fadeState({
      clientWidth: rail.clientWidth,
      scrollWidth: rail.scrollWidth,
      scrollLeft: rail.scrollLeft,
    })
    setFade((current) => (current === next ? current : next))
  }, [])

  // The first run restores the remembered offset; later runs only clamp it to
  // the new content, because scrolling must not be undone by a re-render.
  useLayoutEffect(() => {
    const rail = railRef.current
    if (!rail) return
    const max = rail.scrollWidth - rail.clientWidth
    if (!restored.current) {
      rail.scrollLeft = clampScroll(scroll, max)
      restored.current = true
    } else {
      rail.scrollLeft = clampScroll(rail.scrollLeft, max)
    }
    refreshFade()
  }, [scroll, signature, refreshFade])

  useEffect(() => {
    const rail = railRef.current
    if (!rail || typeof ResizeObserver === 'undefined') return undefined
    const observer = new ResizeObserver(refreshFade)
    observer.observe(rail)
    return () => observer.disconnect()
  }, [refreshFade])

  const remember = useCallback(
    (value) => {
      onScroll?.(value)
    },
    [onScroll],
  )

  const flushSave = useCallback(() => {
    if (!saveTimer.current) return
    window.clearTimeout(saveTimer.current)
    saveTimer.current = 0
    const rail = railRef.current
    if (rail) remember(rail.scrollLeft)
  }, [remember])

  const queueSave = useCallback(() => {
    const rail = railRef.current
    if (!rail) return
    window.clearTimeout(saveTimer.current)
    saveTimer.current = window.setTimeout(() => {
      saveTimer.current = 0
      remember(rail.scrollLeft)
    }, SAVE_DELAY)
  }, [remember])

  // The popup is destroyed on close, so the last position has to be written
  // before the page goes away; scrollend covers a trackpad flick, the timeout
  // covers a wheel that stops with momentum.
  useEffect(() => {
    const onHide = () => {
      if (document.hidden) flushSave()
    }
    const onEnd = () => flushSave()
    const rail = railRef.current

    window.addEventListener('pagehide', flushSave)
    document.addEventListener('visibilitychange', onHide)
    rail?.addEventListener('scrollend', onEnd)

    return () => {
      flushSave()
      window.removeEventListener('pagehide', flushSave)
      document.removeEventListener('visibilitychange', onHide)
      rail?.removeEventListener('scrollend', onEnd)
    }
  }, [flushSave])

  // A mouse wheel is vertical; over a horizontal rail it should pan the rail
  // rather than the list behind it, until the rail reaches either end.
  useEffect(() => {
    const rail = railRef.current
    if (!rail) return undefined

    const onWheel = (event) => {
      if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return
      const max = rail.scrollWidth - rail.clientWidth
      if (max <= 1) return
      const next = rail.scrollLeft + event.deltaY
      if (next < 0 || next > max) return
      event.preventDefault()
      rail.scrollLeft = next
    }

    rail.addEventListener('wheel', onWheel, { passive: false })
    return () => rail.removeEventListener('wheel', onWheel)
  }, [])

  const onRailScroll = () => {
    refreshFade()
    setTip(null)
    queueSave()
  }

  const onRailKeyDown = (event) => {
    const rail = railRef.current
    if (!rail || event.target !== rail) return
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    rail.scrollBy({ left: event.key === 'ArrowLeft' ? -140 : 140, behavior: 'smooth' })
  }

  const showTip = (row, element) => {
    const rect = element.getBoundingClientRect()
    const room = Math.max(8, window.innerWidth - TIP_WIDTH - 8)
    const left = Math.max(8, Math.min(rect.left + rect.width / 2 - TIP_WIDTH / 2, room))
    setTip({ row, left, top: rect.top - 8 })
  }

  const hideTip = useCallback(() => setTip(null), [])

  return (
    <div className="pins-strip" data-fade={fade}>
      <div
        className="pins-rail"
        ref={railRef}
        role="region"
        aria-label="Frequent links"
        tabIndex={0}
        onScroll={onRailScroll}
        onKeyDown={onRailKeyDown}
      >
        {groups.map((group) => (
          <div className="pins-group" key={group.id}>
            <span className="pins-label" title={group.name}>
              {group.name}
            </span>
            {group.links.map((row) => (
              <button
                key={row.id}
                type="button"
                className="pins-tile"
                aria-label={`${row.name} — ${row.url}`}
                onClick={() => {
                  hideTip()
                  onOpen?.(row.id, row.url)
                }}
                onMouseEnter={(event) => showTip(row, event.currentTarget)}
                onMouseLeave={hideTip}
                onFocus={(event) => showTip(row, event.currentTarget)}
                onBlur={hideTip}
              >
                <Favicon
                  className="pins-fav"
                  url={row.url}
                  fallback={row.monogram}
                  size={20}
                />
              </button>
            ))}
          </div>
        ))}
      </div>

      <span className="pins-fade end" aria-hidden="true" />

      <button
        type="button"
        className="pins-manage"
        aria-label="Manage frequent links"
        title="Manage frequent links"
        onClick={onManage}
      >
        <Icon name="settings" size={15} />
      </button>

      {tip &&
        createPortal(
          <div
            className="pins-tip"
            role="tooltip"
            style={{ left: `${tip.left}px`, top: `${tip.top}px` }}
          >
            <span className="pins-tip-name">{tip.row.name}</span>
            <span className="pins-tip-url">{tip.row.url}</span>
          </div>,
          document.body,
        )}
    </div>
  )
}
