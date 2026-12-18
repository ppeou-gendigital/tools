// The board: measure the pan, pack the lanes, paint. All geometry lives in
// engine.js; this file only turns the result into elements and wires the pan.
//
// Two rules from the doc are load-bearing here: measure the pan (not the
// window) and re-measure when the lanes arrive, because a first paint with no
// lanes gives the pan no content.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { fadeState, measureBoard, packBoard, panThumb } from './engine.js'
import { Icon } from './icons.jsx'

const EMPTY_SET = new Set()

const THUMB_INSET = 18
const THUMB_MIN = 28
const THUMB_VISIBLE_MS = 900

function sameGeometry(a, b) {
  if (!a || !b) return false
  return (
    a.u === b.u &&
    a.gap === b.gap &&
    a.half === b.half &&
    a.laneWidth === b.laneWidth &&
    a.laneGap === b.laneGap &&
    a.groupGap === b.groupGap &&
    a.headHeight === b.headHeight &&
    a.laneHeadHeight === b.laneHeadHeight &&
    a.reserve === b.reserve &&
    a.maxRows === b.maxRows &&
    a.panWidth === b.panWidth &&
    a.panHeight === b.panHeight
  )
}

function Fragment({ fragment, onOpen, selecting, selected, onSelect }) {
  return (
    <div className="board-fragment">
      {fragment.head ? (
        <header className="group-head">
          <span className="group-dot" aria-hidden="true" />
          <h3 className="group-title">
            {fragment.continued && (
              <span className="continued" aria-hidden="true">
                ↳
              </span>
            )}
            {fragment.name}
          </h3>
          {fragment.aside ? <span className="group-aside">{fragment.aside}</span> : null}
        </header>
      ) : fragment.reserve > 0 ? (
        <div className="group-head spacer" aria-hidden="true" />
      ) : null}

      <div
        className="fragment-grid"
        style={{ gridTemplateRows: `repeat(${fragment.used}, var(--half))` }}
      >
        {fragment.tiles.map((tile) => {
          const picked = selecting && selected.has(tile.ref)
          return (
            <button
              key={tile.ref}
              type="button"
              className="metro-tile"
              data-size={tile.size}
              data-selected={selecting ? (picked ? 'true' : 'false') : undefined}
              style={{
                gridColumn: `${tile.x + 1} / span ${tile.w}`,
                gridRow: `${tile.r + 1} / span ${tile.h}`,
              }}
              aria-label={
                selecting ? `${tile.aria} · ${picked ? 'selected' : 'not selected'}` : tile.aria
              }
              aria-pressed={selecting ? picked : undefined}
              title={
                selecting
                  ? picked
                    ? 'Remove from the selection'
                    : 'Add to the selection'
                  : tile.aria
              }
              onClick={() => (selecting ? onSelect(tile) : onOpen(tile))}
            >
              {selecting && tile.size !== 'xs' && (
                <span className="tile-check" aria-hidden="true">
                  {picked ? <Icon name="check" size={12} /> : null}
                </span>
              )}
              {tile.size === 'xs' ? (
                <span className="tile-mono" aria-hidden="true">
                  {tile.monogram}
                </span>
              ) : (
                <>
                  <span className="tile-top">
                    <span className="tile-mono" aria-hidden="true">
                      {tile.monogram}
                    </span>
                    <span className="tile-verb">Open</span>
                  </span>
                  {tile.content ? <span className="tile-content">{tile.content}</span> : null}
                  <span className="tile-foot">
                    <span className="tile-name">{tile.name}</span>
                    {tile.detail ? <span className="tile-detail">{tile.detail}</span> : null}
                  </span>
                </>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}

function Lane({ lane, columns, index, onOpen, selecting, selected, onSelect }) {
  const firstNamed = lane.items.find((item) => item.name)
  const label = lane.name ?? firstNamed?.name ?? `Lane ${index + 1}`

  return (
    <section className="board-lane" aria-label={label}>
      {lane.name ? <span className="lane-name">{lane.name}</span> : <span className="lane-name" aria-hidden="true" />}
      <div className="lane-columns">
        {columns.map((column, columnIndex) => (
          <div className="lane-column" key={columnIndex}>
            {column.fragments.map((fragment) => (
              <Fragment
                key={fragment.id}
                fragment={fragment}
                onOpen={onOpen}
                selecting={selecting}
                selected={selected}
                onSelect={onSelect}
              />
            ))}
          </div>
        ))}
      </div>
    </section>
  )
}

export function Board({
  lanes,
  onOpen,
  selecting = false,
  selected,
  onSelect,
  unitMode = 'auto',
  unit,
  children,
}) {
  const picked = selected ?? EMPTY_SET
  const panRef = useRef(null)
  const scrollerRef = useRef(null)
  const lanesRef = useRef(null)
  const thumbRef = useRef(null)
  const thumbTimer = useRef(0)
  const [geom, setGeom] = useState(null)

  const measure = useCallback(() => {
    const scroller = scrollerRef.current
    if (!scroller) return

    const next = measureBoard({
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
      panWidth: scroller.clientWidth,
      panHeight: scroller.clientHeight,
      unitMode,
      unit,
      laneHeads: lanes.some((lane) => Boolean(lane.name)),
      groupHeads: lanes.some((lane) => lane.items.some((item) => Boolean(item.name))),
    })
    setGeom((previous) => (sameGeometry(previous, next) ? previous : next))
  }, [lanes, unitMode, unit])

  // Measure on mount, when the lanes change, when the pan resizes, and when the
  // window does (the unit and the tier read the viewport, not the pan).
  useEffect(() => {
    measure()
    const scroller = scrollerRef.current
    if (!scroller) return undefined

    window.addEventListener('resize', measure)
    if (typeof ResizeObserver === 'undefined') {
      return () => window.removeEventListener('resize', measure)
    }
    const observer = new ResizeObserver(measure)
    observer.observe(scroller)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [measure])

  const packed = useMemo(() => (geom ? packBoard(lanes, geom) : []), [lanes, geom])

  const updateChrome = useCallback(({ show = false } = {}) => {
    const scroller = scrollerRef.current
    const pan = panRef.current
    const thumb = thumbRef.current
    if (!scroller || !pan || !thumb) return

    const { clientWidth, scrollWidth, scrollLeft } = scroller
    pan.dataset.fade = fadeState({ clientWidth, scrollWidth, scrollLeft })

    const next = panThumb({ clientWidth, scrollWidth, scrollLeft, inset: THUMB_INSET, min: THUMB_MIN })
    if (!next.visible) {
      thumb.style.width = '0px'
      thumb.classList.remove('show')
      return
    }

    // panThumb already offsets by the inset, and it measures from the scroller,
    // which sits two pixels left of the pan's gutter for the focus bleed. Pan
    // coordinates therefore line up with the numbers it returns.
    thumb.style.width = `${next.width}px`
    thumb.style.left = `${next.left}px`
    if (show) {
      thumb.classList.add('show')
      clearTimeout(thumbTimer.current)
      thumbTimer.current = setTimeout(() => thumb.classList.remove('show'), THUMB_VISIBLE_MS)
    }
  }, [])

  // The pan is the scroll container: no scrollbar, wheel pans sideways, arrows
  // jump lane starts.
  useEffect(() => {
    const scroller = scrollerRef.current
    if (!scroller) return undefined

    const onScroll = () => updateChrome({ show: true })

    const onWheel = (event) => {
      if (event.ctrlKey || event.metaKey || event.shiftKey) return
      const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY
      if (!delta) return
      event.preventDefault()
      scroller.scrollLeft += delta
    }

    const laneStarts = () => {
      const root = lanesRef.current
      if (!root) return []
      return [...root.querySelectorAll('.board-lane')].map((lane) => lane.offsetLeft)
    }

    const onKeyDown = (event) => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
      event.preventDefault()
      const motion = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'

      if (event.key === 'Home') return scroller.scrollTo({ left: 0, behavior: motion })
      if (event.key === 'End') return scroller.scrollTo({ left: scroller.scrollWidth, behavior: motion })

      const starts = laneStarts()
      if (!starts.length) return
      const forward = event.key === 'ArrowRight'
      const x = scroller.scrollLeft
      const target = forward
        ? starts.find((value) => value > x + 4)
        : [...starts].reverse().find((value) => value < x - 4)
      scroller.scrollTo({
        left: target ?? (forward ? starts[starts.length - 1] : 0),
        behavior: motion,
      })
    }

    scroller.addEventListener('scroll', onScroll, { passive: true })
    scroller.addEventListener('wheel', onWheel, { passive: false })
    scroller.addEventListener('keydown', onKeyDown)
    return () => {
      scroller.removeEventListener('scroll', onScroll)
      scroller.removeEventListener('wheel', onWheel)
      scroller.removeEventListener('keydown', onKeyDown)
    }
  }, [updateChrome])

  // Repacked lanes change the scroll width, so the fade and thumb follow.
  useEffect(() => {
    updateChrome()
  }, [packed, updateChrome])

  useEffect(
    () => () => {
      clearTimeout(thumbTimer.current)
    },
    [],
  )

  const style = geom
    ? {
        '--u': `${geom.u}px`,
        '--gap': `${geom.gap}px`,
        '--half': `${geom.half}px`,
        '--lane-width': `${geom.laneWidth}px`,
        '--lane-gap': `${geom.laneGap}px`,
        '--group-gap': `${geom.groupGap}px`,
        '--head-h': `${geom.headHeight}px`,
        '--lane-head-h': `${geom.laneHeadHeight}px`,
      }
    : undefined

  return (
    <div className="board">
      <div className="board-view" style={style}>
        <div className="board-pan" ref={panRef} data-fade="none">
          <div
            className="board-scroller"
            ref={scrollerRef}
            tabIndex={0}
            role="region"
            aria-label="Bookmarks"
            aria-roledescription="pannable board"
          >
            <div className="board-lanes" ref={lanesRef}>
              {packed.map(({ lane, columns }, index) => (
                <Lane
                  key={lane.id}
                  lane={lane}
                  columns={columns}
                  index={index}
                  onOpen={onOpen}
                  selecting={selecting}
                  selected={picked}
                  onSelect={onSelect}
                />
              ))}
            </div>
          </div>

          <span className="edge start" aria-hidden="true" />
          <span className="edge end" aria-hidden="true" />
          <span className="pan-thumb" ref={thumbRef} aria-hidden="true" />
        </div>

        {children}
      </div>
    </div>
  )
}
