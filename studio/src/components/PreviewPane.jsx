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

function measureWidths(iframe) {
  const doc = iframe?.contentDocument
  if (!doc) return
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
