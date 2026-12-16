import { useEffect, useRef } from 'react'

const PAN_STEP_FALLBACK = 0.8
const FADE_MS = 900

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
// trackpad's natural scroll, a vertical wheel, or the arrow/Home/End keys.
export function BoardPan({ panRef, scrollerRef, ariaLabel = 'Dashboard lanes', children }) {
  const barRef = useRef(null)
  const thumbRef = useRef(null)

  useEffect(() => {
    const scroller = scrollerRef.current
    const pan = panRef.current
    const bar = barRef.current
    const thumb = thumbRef.current
    if (!scroller || !pan || !bar || !thumb) return undefined

    let fadeTimer = 0

    function update() {
      const max = scroller.scrollWidth - scroller.clientWidth
      if (max <= 1) {
        pan.dataset.scroll = 'none'
        bar.dataset.on = 'false'
        return
      }
      const atStart = scroller.scrollLeft <= 1
      const atEnd = scroller.scrollLeft >= max - 1
      pan.dataset.scroll = atStart ? 'start' : atEnd ? 'end' : 'middle'
      thumb.style.width = `${(scroller.clientWidth / scroller.scrollWidth) * 100}%`
      thumb.style.left = `${(scroller.scrollLeft / scroller.scrollWidth) * 100}%`
    }

    function onScroll() {
      update()
      if (scroller.scrollWidth <= scroller.clientWidth + 1) return
      bar.dataset.on = 'true'
      clearTimeout(fadeTimer)
      fadeTimer = setTimeout(() => {
        bar.dataset.on = 'false'
      }, FADE_MS)
    }

    // Win8 maps the wheel to the horizontal surface.
    function onWheel(event) {
      if (event.ctrlKey || event.metaKey || event.shiftKey) return
      if (Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return
      if (scroller.scrollWidth <= scroller.clientWidth + 1) return
      const delta = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaY
      if (!delta) return
      event.preventDefault()
      scroller.scrollLeft += delta
    }

    function onKeyDown(event) {
      const max = scroller.scrollWidth - scroller.clientWidth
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
        left,
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
      })
    }

    update()
    const frame = requestAnimationFrame(update)
    scroller.addEventListener('scroll', onScroll, { passive: true })
    scroller.addEventListener('wheel', onWheel, { passive: false })
    scroller.addEventListener('keydown', onKeyDown)
    window.addEventListener('resize', update)
    const observer =
      typeof ResizeObserver === 'function' ? new ResizeObserver(() => update()) : null
    observer?.observe(scroller)

    return () => {
      cancelAnimationFrame(frame)
      clearTimeout(fadeTimer)
      scroller.removeEventListener('scroll', onScroll)
      scroller.removeEventListener('wheel', onWheel)
      scroller.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('resize', update)
      observer?.disconnect()
      delete pan.dataset.scroll
    }
  }, [panRef, scrollerRef])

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
