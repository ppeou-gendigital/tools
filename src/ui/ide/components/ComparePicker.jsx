import { useState } from 'react'
import { IconArrowsExchange } from '@tabler/icons-react'
import { Modal } from './Dialog.jsx'

function Side({ label, value, onChange, files, docs }) {
  const needsUrl = value.selection === 'url'
  const id = `compare-${label.toLowerCase()}`
  return (
    <div className="compare-picker-side form">
      <h3 className="picker-label" id={`${id}-label`}>
        {label}
      </h3>
      <label htmlFor={`${id}-source`}>Source</label>
      <select
        id={`${id}-source`}
        name={`${id}-source`}
        aria-labelledby={`${id}-label`}
        value={value.selection}
        onChange={(event) => onChange({ ...value, selection: event.target.value })}
      >
        <option value="" disabled>
          Choose a file or source…
        </option>
        {docs.length ? (
          <optgroup label="Open files">
            {docs.map((doc) => (
              <option key={`doc:${doc.id}`} value={`doc:${doc.id}`}>
                {doc.name}
              </option>
            ))}
          </optgroup>
        ) : null}
        {files.length ? (
          <optgroup label="Workspace files">
            {files.slice(0, 500).map((file) => (
              <option key={`file:${file.path}`} value={`file:${file.path}`}>
                {file.path}
              </option>
            ))}
          </optgroup>
        ) : null}
        <optgroup label="Other">
          <option value="clipboard">Clipboard text</option>
          <option value="url">Remote URL…</option>
        </optgroup>
      </select>
      {needsUrl ? (
        <>
          <label htmlFor={`${id}-url`}>Address</label>
          <input
            id={`${id}-url`}
            name={`${id}-url`}
            value={value.url ?? ''}
            placeholder="https://raw.githubusercontent.com/…"
            onChange={(event) => onChange({ ...value, url: event.target.value })}
          />
        </>
      ) : (
        <p className="picker-hint">
          {value.selection === 'clipboard'
            ? 'Uses the text currently on your clipboard.'
            : value.selection?.startsWith('file:')
              ? 'Reads the file from the active workspace.'
              : 'Uses the current buffer of the selected tab.'}
        </p>
      )}
    </div>
  )
}

export function ComparePicker({ docs, files, initialLeft, initialRight, onCompare, onCancel }) {
  const [left, setLeft] = useState(
    initialLeft ?? { selection: docs[0] ? `doc:${docs[0].id}` : 'clipboard', url: '' },
  )
  const [right, setRight] = useState(
    initialRight ?? {
      selection: docs[1] ? `doc:${docs[1].id}` : docs[0] ? `doc:${docs[0].id}` : 'url',
      url: '',
    },
  )

  const ready =
    left.selection &&
    right.selection &&
    (left.selection !== 'url' || left.url.trim()) &&
    (right.selection !== 'url' || right.url.trim())

  const swap = () => {
    setLeft(right)
    setRight(left)
  }

  return (
    <Modal
      title="Compare files"
      subtitle="Choose a source for each side: open files, workspace files, clipboard text or a URL."
      onClose={onCancel}
      width={820}
      footer={
        <>
          <button className="btn ghost" onClick={onCancel}>
            Cancel
          </button>
          <button className="btn primary" disabled={!ready} onClick={() => onCompare(left, right)}>
            Compare
          </button>
        </>
      }
    >
      <div className="compare-picker">
        <Side label="Left" value={left} onChange={setLeft} files={files} docs={docs} />
        <div className="compare-swap">
          <button className="icon-btn" type="button" title="Swap sides" aria-label="Swap sides" onClick={swap}>
            <IconArrowsExchange size={17} />
          </button>
          <span>swap</span>
        </div>
        <Side label="Right" value={right} onChange={setRight} files={files} docs={docs} />
      </div>
    </Modal>
  )
}
