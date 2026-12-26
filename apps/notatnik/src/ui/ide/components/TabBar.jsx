import { useEffect, useRef } from 'react'
import { IconArrowsDiff, IconPlus, IconX } from '@tabler/icons-react'
import { compareTooltip } from '../../../lib/compareLabels.js'
import { docPathTooltip } from '../../../lib/docPath.js'

export function TabBar({
  docs,
  workspaces = [],
  activeId,
  comparisons = [],
  activeComparisonId = null,
  onSelect,
  onClose,
  onNew,
  onSelectComparison,
  onCloseComparison,
}) {
  const activeRef = useRef(null)
  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [activeId, activeComparisonId])

  return (
    <div className="tabbar" role="tablist" aria-label="Open files">
      <div className="tab-scroll">
        {docs.map((doc) => {
          const dirty = doc.text !== doc.savedText
          const active = doc.id === activeId
          return (
            <div
              key={doc.id}
              role="tab"
              aria-selected={active}
              tabIndex={active ? 0 : -1}
              ref={active ? activeRef : undefined}
              className={`tab ${active ? 'active' : ''} ${doc.readOnly ? 'readonly' : ''}`}
              title={docPathTooltip(doc, workspaces, { dirty })}
              onClick={() => onSelect(doc.id)}
              onAuxClick={(event) => {
                if (event.button === 1) onClose(doc.id)
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') onSelect(doc.id)
              }}
            >
              <span className="tab-name">{doc.name}</span>
              <button
                className={`tab-close ${dirty ? 'is-dirty' : ''}`}
                title={dirty ? 'Unsaved changes — click to close' : 'Close'}
                aria-label={`Close ${doc.name}${dirty ? ', unsaved changes' : ''}`}
                onClick={(event) => {
                  event.stopPropagation()
                  onClose(doc.id)
                }}
              >
                {dirty ? <span className="tab-dirty" aria-hidden="true" /> : null}
                <IconX size={13} className="tab-close-icon" />
              </button>
            </div>
          )
        })}
        {comparisons.map((session) => {
          const active = session.id === activeComparisonId
          return (
            <div
              key={session.id}
              role="tab"
              aria-selected={active}
              tabIndex={active ? 0 : -1}
              ref={active ? activeRef : undefined}
              className={`tab compare-tab ${active ? 'active' : ''}`}
              title={`Compare tab\n\n${compareTooltip(session)}`}
              onClick={() => onSelectComparison(session.id)}
              onAuxClick={(event) => {
                if (event.button === 1) onCloseComparison(session.id)
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') onSelectComparison(session.id)
              }}
            >
              <IconArrowsDiff size={13} className="tab-compare-icon" />
              <span className="tab-name">{session.title}</span>
              <button
                className="tab-close"
                title="Close comparison"
                aria-label={`Close ${session.title} comparison`}
                onClick={(event) => {
                  event.stopPropagation()
                  onCloseComparison(session.id)
                }}
              >
                <IconX size={13} className="tab-close-icon" />
              </button>
            </div>
          )
        })}
      </div>
      <button className="tab-new" onClick={onNew} title="New file (⌥N)" aria-label="New file">
        <IconPlus size={15} />
      </button>
    </div>
  )
}
