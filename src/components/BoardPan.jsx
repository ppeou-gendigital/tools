import { useEffect, useRef } from 'react'
import { panThumb } from '../lib/panThumb.js'
import { clampLeft, readPanLeft, writePanLeft } from '../lib/panMemory.js'

const PAN_STEP_FALLBACK = 0.8
const FADE_MS = 900
// The resting offset is written shortly after the last scroll event, and once
// more when the document goes away, so closing the popup right after a pan
// still remembers where it was.
const SAVE_MS = 160

// One lane, plus the lane gap, is the natural keyboard scroll step.
function laneStep(scroller) {
  const lane = scroller.querySelector('.board-lane')
  if (!lane) return scroller.clientWidth * PAN_STEP_FALLBACK
  const lanes = scroller.querySelector('.board-lanes')
  const gap = lanes ? Number.parseFloat(getComputedStyle(lanes).columnGap) || 0 : 0
  return lane.getBoundingClientRect().width + gap
}

// The horizontal surface under the lanes. The native scrollbar stays hidden: a
// 3px thumb fades in while the board moves, then out again, so it never costs a
// row. Edge fades mark content on either side. The surface never pans by
// dragging: a press belongs to the tile under it, so the board moves on the
// trackpad, a wheel, or the arrow/Home/End keys, and it is free to rest
// anywhere — there is no snap to fight the gesture.
//
// With a `storageKey` the pan reopens where it was left: the offset is applied
// after the lanes are laid out (the popup paints its loader first and the AEM
// lane arrives with the tab), and saved whenever the reader rests.
export function BoardPan({
  panRef,
  scrollerRef,
  ariaLabel = 'Dashboard lanes',
  storageKey = null,
  children,
}) {
  const barRef = useRef(null)
  const thumbRef = useRef(null)

  useEffect(() => {
    const scroller = scrollerRef.current
    const pan = panRef.current
    const bar = barRef.current
    const thumb = thumbRef.current
    if (!scroller || !pan || !bar || !thumb) return undefined

    const store = typeof window === 'undefined' ? null : window.localStorage
    let fadeTimer = 0
    let saveTimer = 0
    // The saved offset is applied as soon as the board can hold it. A restore
    // that had to clamp (the lane has not arrived yet, or the board is shorter
    // than when it was saved) keeps `pending`, so the position lands once the
    // content grows.
    let pending = storageKey ? readPanLeft(store, storageKey) : null
    // The offset a programmatic scroll aimed at, so its own scroll event is not
    // mistaken for the reader moving and cancelling the restore.
    let applying = null

    function maxLeft() {
      return scroller.scrollWidth - scroller.clientWidth
    }

    function update() {
      const thumbBox = panThumb({
        scrollLeft: scroller.scrollLeft,
        scrollWidth: scroller.scrollWidth,
        clientWidth: scroller.clientWidth,
        track: bar.clientWidth,
      })
      if (!thumbBox) {
        pan.dataset.scroll = 'none'
        bar.dataset.on = 'false'
        return
      }
      const max = maxLeft()
      const atStart = scroller.scrollLeft <= 1
      const atEnd = scroller.scrollLeft >= max - 1
      pan.dataset.scroll = atStart ? 'start' : atEnd ? 'end' : 'middle'
      thumb.style.width = `${thumbBox.width}px`
      thumb.style.left = `${thumbBox.left}px`
    }

    function save() {
      if (pending !== null) return
      writePanLeft(store, storageKey, scroller.scrollLeft)
    }

    function applyPending() {
      if (pending === null) return
      const target = Math.round(clampLeft(pending, maxLeft()))
      if (target === Math.round(scroller.scrollLeft)) {
        if (target === pending) pending = null
        return
      }
      applying = target
      scroller.scrollLeft = target
      if (target === pending) pending = null
    }

    function onScroll() {
      update()
      if (applying !== null) {
        const landed = Math.abs(Math.round(scroller.scrollLeft) - applying) <= 1
        applying = null
        if (landed) return
      }
      // A real scroll is the reader's: stop chasing the saved offset.
      pending = null
      if (storageKey) {
        clearTimeout(saveTimer)
        saveTimer = setTimeout(save, SAVE_MS)
      }
      if (scroller.scrollWidth <= scroller.clientWidth + 1) return
      bar.dataset.on = 'true'
      clearTimeout(fadeTimer)
      fadeTimer = setTimeout(() => {
        bar.dataset.on = 'false'
      }, FADE_MS)
    }

    // A vertical wheel pans the board sideways, by as much as the wheel turned.
    function onWheel(event) {
      if (event.ctrlKey || event.metaKey || event.shiftKey) return
      if (Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return
      if (maxLeft() <= 1) return
      const delta = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaY
      if (!delta) return
      event.preventDefault()
      scroller.scrollLeft += delta
    }

    function onKeyDown(event) {
      const max = maxLeft()
      if (max <= 1) return
      const step = laneStep(scroller)
      let left = null
      if (event.key === 'ArrowRight') left = scroller.scrollLeft + step
      else if (event.key === 'ArrowLeft') left = scroller.scrollLeft - step
      else if (event.key === 'Home') left = 0
      else if (event.key === 'End') left = max
      if (left === null) return
      event.preventDefault()
      scroller.scrollTo({
        left: clampLeft(left, max),
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
      })
    }

    function onResize() {
      applyPending()
      update()
    }

    update()
    applyPending()
    const frame = requestAnimationFrame(update)
    scroller.addEventListener('scroll', onScroll, { passive: true })
    scroller.addEventListener('wheel', onWheel, { passive: false })
    scroller.addEventListener('keydown', onKeyDown)
    window.addEventListener('resize', onResize)
    // The popup can be closed without unmounting React; pagehide is the last
    // point at which the offset can still be written.
    window.addEventListener('pagehide', save)
    const observer =
      typeof ResizeObserver === 'function'
        ? new ResizeObserver(onResize)
        : null
    observer?.observe(scroller)
    // A lane that arrives after the popup opens (the AEM lane waits for the
    // tab) widens the content without resizing the scroller, so watch the
    // content box too: that is also when a clamped restore can land.
    if (observer && scroller.firstElementChild) observer.observe(scroller.firstElementChild)

    return () => {
      cancelAnimationFrame(frame)
      clearTimeout(fadeTimer)
      clearTimeout(saveTimer)
      save()
      scroller.removeEventListener('scroll', onScroll)
      scroller.removeEventListener('wheel', onWheel)
      scroller.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('resize', onResize)
      window.removeEventListener('pagehide', save)
      observer?.disconnect()
      delete pan.dataset.scroll
    }
  }, [panRef, scrollerRef, storageKey])

  return (
    <div className="board-pan" ref={panRef}>
      <div
        className="board-scroller"
        ref={scrollerRef}
        role="region"
        aria-label={ariaLabel}
        tabIndex={0}
      >
        {children}
      </div>
      <div className="board-panbar" ref={barRef} data-on="false" aria-hidden="true">
        <i ref={thumbRef} />
      </div>
    </div>
  )
}
