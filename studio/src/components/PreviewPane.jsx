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

function measureWidths(iframe) {
  const doc = iframe?.contentDocument
  if (!doc) return
  measureSpans(doc)
  for (const el of doc.querySelectorAll(MEASURED)) {
    const width = el.getBoundingClientRect().width
    const slot = el.querySelector('.demo-w')
    if (!width || !slot) continue
    const next = `· ${formatWidth(width)}`
    if (slot.textContent !== next) slot.textContent = next
  }
}

/**
 * The measured frame only: the island owns the controls and the readouts, so
 * Mantine chrome never enters this document.
 */
export function PreviewPane({ doc, viewport, active }) {
  const frameRef = useRef(null)

  // Width changes only resize the iframe; config changes rebuild its document.
  // Measure after layout in both cases, and again once the document loads.
  useEffect(() => {
    if (!active) return
    const raf = window.requestAnimationFrame(() => measureWidths(frameRef.current))
    return () => window.cancelAnimationFrame(raf)
  }, [doc, viewport, active])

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
          onLoad={() => measureWidths(frameRef.current)}
          style={{ width: `${viewport}px` }}
        />
      </div>
    </div>
  )
}
