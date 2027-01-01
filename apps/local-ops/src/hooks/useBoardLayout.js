import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { measureBoard, packBoard, visibleColumns } from '../lib/board.js'
import { publishGeometry } from '../lib/boardGeometry.js'

const FALLBACK = { width: 1280, height: 800 }

// Measures the pan, packs the authored lanes into it, and reports how much of
// the board is actually on screen. Sizes come from the pan, never from a media
// query, so the board fills whatever space the shell gives it.
export function useBoardLayout({ panRef, scrollerRef, lanes, prefs, publish = true }) {
  const { unitMode = 'auto', unit = 80, laneGap = 'auto' } = prefs ?? {}
  const [geom, setGeom] = useState(null)
  const [visible, setVisible] = useState(0)
  const frameRef = useRef(0)

  const namedLane = useMemo(
    () => (lanes ?? []).some((lane) => Boolean(lane.name)),
    [lanes],
  )
  const namedGroup = useMemo(
    () =>
      (lanes ?? []).some((lane) =>
        (lane.items ?? []).some((item) => item.kind === 'group' && item.name),
      ),
    [lanes],
  )

  const readCoverage = useCallback(() => {
    const scroller = scrollerRef.current
    if (!scroller) return
    const view = scroller.getBoundingClientRect()
    const rects = [...scroller.querySelectorAll('.lane-column')].map((node) =>
      node.getBoundingClientRect(),
    )
    setVisible(visibleColumns(rects, view))
  }, [scrollerRef])

  const measure = useCallback(() => {
    const pan = panRef.current
    const viewport = typeof window === 'undefined' ? FALLBACK : window

    const width = viewport.innerWidth || FALLBACK.width
    const height = viewport.innerHeight || FALLBACK.height
    const panRect = pan?.getBoundingClientRect()
    // Lanes live inside the scroller; its inner width is what the coverage
    // floors are measured against. The pan's height is the row budget.
    const scroller = scrollerRef.current
    const laneWidth = scroller?.clientWidth || panRect?.width || width

    const next = measureBoard({
      viewportWidth: width,
      viewportHeight: height,
      panWidth: laneWidth,
      panHeight: panRect?.height ?? height - 72,
      unitMode,
      unit,
      laneGap,
      laneHeads: namedLane,
    })

    setGeom((previous) =>
      previous &&
      previous.u === next.u &&
      previous.maxRows === next.maxRows &&
      previous.laneGap === next.laneGap &&
      previous.laneHeadHeight === next.laneHeadHeight
        ? previous
        : next,
    )
  }, [panRef, scrollerRef, unitMode, unit, laneGap, namedLane])

  // Measure now, then read coverage after the browser has laid out what the new
  // geometry produced.
  const scheduleMeasure = useCallback(() => {
    if (typeof window === 'undefined') return
    cancelAnimationFrame(frameRef.current)
    frameRef.current = requestAnimationFrame(() => {
      measure()
      frameRef.current = requestAnimationFrame(readCoverage)
    })
  }, [measure, readCoverage])

  // `lanes` is a dependency because the board can mount after this effect has
  // run: the popup shows its loader first, so the pan does not exist yet and
  // the first measure falls back to the window height. Re-measuring (and
  // observing the pan) when the lanes arrive is what keeps the row budget and
  // the packing honest.
  useEffect(() => {
    measure()
    const observer =
      typeof ResizeObserver === 'function'
        ? new ResizeObserver(() => scheduleMeasure())
        : null
    if (panRef.current) observer?.observe(panRef.current)
    window.addEventListener('resize', scheduleMeasure)
    return () => {
      cancelAnimationFrame(frameRef.current)
      observer?.disconnect()
      window.removeEventListener('resize', scheduleMeasure)
    }
  }, [lanes, measure, scheduleMeasure, panRef])

  const packed = useMemo(
    () =>
      geom
        ? packBoard(lanes ?? [], { ...geom, groupHeads: namedGroup })
        : { lanes: [], columns: [], totalColumns: 0, tileCount: 0 },
    [lanes, geom, namedGroup],
  )

  // Any change to the packed board changes the rendered columns, so coverage is
  // re-read whenever it changes.
  useEffect(() => {
    if (!geom) return undefined
    const id = requestAnimationFrame(readCoverage)
    return () => cancelAnimationFrame(id)
  }, [packed, geom, readCoverage])

  useEffect(() => {
    if (publish) publishGeometry(geom, visible)
  }, [geom, visible, publish])

  return { geom, packed, visible, measure: scheduleMeasure }
}
