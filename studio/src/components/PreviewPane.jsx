import { useEffect, useRef } from 'react'
import { Text } from '@mantine/core'

/**
 * Every measured node reports its rendered width. The frame itself stays
 * script-free so what we measure is exactly the CSS the generator produced;
 * the studio writes the number into that node's .demo-w slot.
 */
const MEASURED = '.demo-measure'

function formatWidth(value) {
  return `${Math.round(value * 10) / 10}px`
}

/**
 * A span demo labels each cell with the tracks it actually takes at the live
 * breakpoint. Reading the computed `grid-column-end` ("span 4") keeps the
 * label tied to the CSS the generator produced instead of a second copy of
 * the distribution. The mix caption gets the same treatment, plus the total,
 * so it cannot claim twelve columns while the grid is showing six.
 */
function computedSpan(view, el) {
  const match = /^span\s+(\d+)$/.exec(view.getComputedStyle(el).gridColumnEnd.trim())
  return match ? Number(match[1]) : 0
}

function liveColumnCount(doc) {
  const value = doc.defaultView
    ?.getComputedStyle(doc.documentElement)
    .getPropertyValue('--layout-columns')
  return Number.parseInt(value, 10) || 0
}

function measureSpans(doc) {
  const view = doc.defaultView
  if (!view) return
  for (const slot of doc.querySelectorAll('.demo-span')) {
    const cell = slot.closest('.demo-cell')
    if (!cell) continue
    const span = computedSpan(view, cell)
    const next = span ? `span ${span}` : ''
    if (next && slot.textContent !== next) slot.textContent = next
  }
  const columns = liveColumnCount(doc)
  if (!columns) return
  for (const slot of doc.querySelectorAll('.demo-mix')) {
    const grid = slot.closest('.demo-case')?.nextElementSibling
    if (!grid || !grid.classList.contains('demo-grid')) continue
    const spans = [...grid.querySelectorAll('.demo-cell')].map((el) => computedSpan(view, el))
    if (!spans.length || spans.some((span) => !span)) continue
    const total = spans.reduce((sum, span) => sum + span, 0)
    const next = `${spans.join(' + ')} ${
      total === columns ? `= ${columns} cols` : `· wraps at ${columns} cols`
    }`
    if (slot.textContent !== next) slot.textContent = next
  }
}

function measureFlex(doc) {
  for (const deck of doc.querySelectorAll('[data-flex-deck]')) {
    const items = [...deck.querySelectorAll('[data-flex-item]')]
    const slot = deck.closest('.demo-sample')?.querySelector('.demo-flex-meta')
    if (!items.length || !slot) continue

    const rects = items.map((el) => el.getBoundingClientRect())
    const firstTop = Math.round(rects[0].top)
    const lastTop = Math.round(rects[rects.length - 1].top)
    const perLine = (top) => rects.filter((r) => Math.round(r.top) === top).length
    const firstLine = perLine(firstTop)
    const lastRects = rects.filter((r) => Math.round(r.top) === lastTop)
    const deckRect = deck.getBoundingClientRect()

    // Alignment only shows on a partial line: a full line has no free space.
    let align = 'full row'
    if (lastRects.length < firstLine) {
      const left = lastRects[0].left - deckRect.left
      const right = deckRect.right - lastRects[lastRects.length - 1].right
      align =
        Math.abs(left) <= 0.5
          ? 'left'
          : Math.abs(right) <= 0.5
            ? 'right'
            : Math.abs(left - right) <= 0.5
              ? 'centered'
              : 'mixed'
    }

    const itemWidth = Math.round(rects[0].width * 10) / 10
    // The opted-in decks override row-gap per breakpoint, so their caption
    // carries the measured pair; the rest keep the shorter caption.
    let gaps = ''
    if (deck.hasAttribute('data-row-gutter')) {
      const style = getComputedStyle(deck)
      const rowGap = Math.round(parseFloat(style.rowGap) * 10) / 10
      const colGap = Math.round(parseFloat(style.columnGap) * 10) / 10
      gaps = ` · row ${rowGap} · col ${colGap}`
    }
    const next = `${items.length} cards · ${firstLine}-up · last row ${lastRects.length} · ${align} · item ${itemWidth}px${gaps}`
    if (slot.textContent !== next) slot.textContent = next
  }
}

function measureWidths(iframe, onMetrics) {
  const doc = iframe?.contentDocument
  if (!doc) return
  measureSpans(doc)
  measureFlex(doc)
  for (const el of doc.querySelectorAll(MEASURED)) {
    const width = el.getBoundingClientRect().width
    const slot = el.querySelector('.demo-w')
    if (!width || !slot) continue
    const next = `· ${formatWidth(width)}`
    if (slot.textContent !== next) slot.textContent = next
  }
  const metrics = frameMetrics(doc)
  if (metrics) {
    // The painted gutter band follows the space the frame really reserved.
    doc.documentElement.style.setProperty('--demo-gutter', `${metrics.scrollbar}px`)
    onMetrics?.(metrics)
  }
}

/**
 * The frame's own numbers: `innerWidth` is the emulated viewport, `clientWidth`
 * the width the layout really gets once the scrollbar is taken out. The island
 * prints this pair instead of deriving it from the config, so the readout can
 * never claim a width the frame did not render.
 */
function frameMetrics(doc) {
  const view = doc?.defaultView
  const root = doc?.documentElement
  if (!view || !root) return null
  const viewport = Math.round(view.innerWidth)
  if (!viewport) return null
  const visible = Math.round(root.clientWidth)
  return { viewport, scrollbar: Math.max(0, viewport - visible), visible }
}

/**
 * The measured frame only: the island owns the controls and the readouts, so
 * Mantine chrome never enters this document.
 */
export function PreviewPane({ doc, viewport, active, onMetrics }) {
  const frameRef = useRef(null)

  // Width changes only resize the iframe; config changes rebuild its document.
  // Measure after layout in both cases, and again once the document loads.
  useEffect(() => {
    if (!active) return
    const raf = window.requestAnimationFrame(() => measureWidths(frameRef.current, onMetrics))
    return () => window.cancelAnimationFrame(raf)
  }, [doc, viewport, active, onMetrics])

  if (!active) {
    return (
      <div className="stage stage-empty">
        <Text size="sm" c="dimmed">
          Fix the configuration to see a preview.
        </Text>
      </div>
    )
  }

  return (
    <div className="stage">
      <div className="stage-scroll">
        <iframe
          ref={frameRef}
          title="Layout preview"
          srcDoc={doc}
          onLoad={() => measureWidths(frameRef.current, onMetrics)}
          style={{ width: `${viewport}px` }}
        />
      </div>
    </div>
  )
}
