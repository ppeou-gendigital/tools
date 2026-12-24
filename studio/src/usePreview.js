import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { getCore } from './core.js'
import { buildFrameDoc } from './preview.js'

const VIEWPORT_MIN = 240
const VIEWPORT_MAX = 3840
const COMMON_PRESETS = [375, 768, 1024, 1440, 1600]

function presetList(cfg) {
  const widths = []
  for (const bp of cfg.breakpoints) {
    widths.push(Math.max(VIEWPORT_MIN, Math.round(bp.designWidth) - 1), Math.round(bp.designWidth))
  }
  widths.push(...COMMON_PRESETS)
  return [...new Set(widths)].sort((a, b) => a - b)
}

/**
 * Viewport state lives here because two places drive it: the island controls
 * and the stage that renders the frame. Keeping the rebuild guard in one hook
 * preserves the old behavior — typing in the editor must not reset the preview.
 */
export function usePreview(cfg) {
  const CORE = getCore()
  const [viewport, setViewport] = useState(1024)
  const [doc, setDoc] = useState('')
  const [metrics, setMetrics] = useState(null)
  const lastKey = useRef('')
  const lastCfg = useRef(null)

  // The frame reports `innerWidth − clientWidth` after every layout, so the
  // readout prints what was really rendered. The config's `scrollbar` value
  // describes the platform the generated CSS targets; it cannot promise a frame
  // width on its own.
  const reportMetrics = useCallback((next) => {
    setMetrics((prev) =>
      prev &&
      prev.viewport === next.viewport &&
      prev.scrollbar === next.scrollbar &&
      prev.visible === next.visible
        ? prev
        : next,
    )
  }, [])

  useEffect(() => {
    if (!cfg) return
    lastCfg.current = cfg
    const css = CORE.generateCss(cfg)
    // The frame also renders the scrollbar emulation, which is deliberately not
    // part of the generated CSS: a new scrollbar width must rebuild the document
    // even when the stylesheet is byte-identical.
    const key = `${cfg.scrollbar}|${cfg.options.includeScrollbarGutter}|${css}`
    if (key === lastKey.current) return
    lastKey.current = key
    setDoc(buildFrameDoc(cfg))
  }, [CORE, cfg])

  const view = cfg || lastCfg.current
  const presets = useMemo(() => (view ? presetList(view) : []), [view])
  const thresholds = useMemo(
    () => new Set(view ? view.breakpoints.map((bp) => Math.round(bp.designWidth)) : []),
    [view],
  )

  function setWidth(value) {
    const width = Number(value)
    if (!Number.isFinite(width)) return
    setViewport(Math.min(VIEWPORT_MAX, Math.max(VIEWPORT_MIN, Math.round(width))))
  }

  // The normalized config is sorted by design width, so match the active
  // breakpoint back to the editor row by name, not by array position.
  const active = view ? CORE.selectBreakpoint(view, viewport) : null

  // Until the first measurement lands, mirror what the frame will do: reserve
  // `scrollbar` px only when the generated CSS reserves the gutter.
  const reserved = !view
    ? 0
    : view.options?.includeScrollbarGutter === false
      ? 0
      : Math.max(0, Math.round(Number(view.scrollbar) || 0))

  return {
    viewport,
    setWidth,
    doc,
    view,
    presets,
    thresholds,
    active,
    activeName: cfg && active ? active.name : null,
    metrics,
    onMetrics: reportMetrics,
    visible: metrics ? metrics.visible : view ? Math.max(0, viewport - reserved) : 0,
    valid: Boolean(cfg),
  }
}

export { VIEWPORT_MIN, VIEWPORT_MAX }
