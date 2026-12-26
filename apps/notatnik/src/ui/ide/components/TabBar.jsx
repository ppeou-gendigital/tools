import { IconPlus, IconX } from '@tabler/icons-react'

export function TabBar({ docs, activeId, onSelect, onClose, onNew }) {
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
              className={`tab ${active ? 'active' : ''} ${doc.readOnly ? 'readonly' : ''}`}
              title={`${doc.path || doc.name}${dirty ? ' — unsaved changes' : ''}`}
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
      </div>
      <button className="tab-new" onClick={onNew} title="New file (⌥N)" aria-label="New file">
        <IconPlus size={15} />
      </button>
    </div>
  )
}
