import { useState } from 'react'
import { IconPlus, IconX } from '@tabler/icons-react'
import { Modal } from './Dialog.jsx'
import { MAX_COMPARE_SOURCES } from '../../../lib/multidiff.js'

function sourceOrDefault(value, fallback) {
  if (value?.selection) return { selection: value.selection, url: value.url ?? '' }
  return { selection: fallback, url: '' }
}

function SourceCard({ index, source, onChange, onRemove, removable, reference, onReference, files, docs }) {
  const needsUrl = source.selection === 'url'
  const id = `compare-source-${index}`
  return (
    <div className={`compare-source-card ${reference ? 'is-reference' : ''}`}>
      <header className="source-card-head">
        <span className="picker-label">File {index + 1}</span>
        <div className="source-card-actions">
          {removable ? (
            <label className="reference-choice">
              <input
                type="radio"
                name="compare-reference"
                checked={reference}
                onChange={onReference}
              />
              Reference
            </label>
          ) : null}
          {removable ? (
            <button
              className="icon-btn small"
              type="button"
              title={`Remove file ${index + 1}`}
              aria-label={`Remove file ${index + 1}`}
              onClick={onRemove}
            >
              <IconX size={14} />
            </button>
          ) : null}
        </div>
      </header>
      <div className="form">
        <label htmlFor={`${id}-source`}>Source</label>
        <select
          id={`${id}-source`}
          name={`${id}-source`}
          value={source.selection}
          onChange={(event) => onChange({ ...source, selection: event.target.value })}
        >
          <option value="" disabled>
            Choose a file or source…
          </option>
          {docs.length ? (
            <optgroup label="Open files">
              {docs.map((doc) => (
                <option value={`doc:${doc.id}`} key={`doc:${doc.id}`}>
                  {doc.name}
                </option>
              ))}
            </optgroup>
          ) : null}
          {files.length ? (
            <optgroup label="Workspace files">
              {files.slice(0, 500).map((file) => (
                <option value={`file:${file.path}`} key={`file:${file.path}`}>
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
              value={source.url ?? ''}
              placeholder="https://raw.githubusercontent.com/…"
              onChange={(event) => onChange({ ...source, url: event.target.value })}
            />
          </>
        ) : (
          <p className="picker-hint">
            {source.selection === 'clipboard'
              ? 'Uses the text currently on your clipboard.'
              : source.selection?.startsWith('file:')
                ? 'Reads the file from the active workspace.'
                : 'Uses the current buffer of the selected tab.'}
          </p>
        )}
      </div>
    </div>
  )
}

export function ComparePicker({ docs, files, initialLeft, initialRight, onCompare, onCancel }) {
  const [sources, setSources] = useState(() => [
    sourceOrDefault(initialLeft, docs[0] ? `doc:${docs[0].id}` : 'clipboard'),
    sourceOrDefault(
      initialRight,
      docs[1] ? `doc:${docs[1].id}` : docs[0] ? `doc:${docs[0].id}` : 'url',
    ),
  ])
  const [referenceIndex, setReferenceIndex] = useState(0)

  const update = (index, source) => {
    setSources((current) => current.map((entry, at) => (at === index ? source : entry)))
  }

  const remove = (index) => {
    if (sources.length <= 2) return
    setSources((current) => current.filter((_, at) => at !== index))
    setReferenceIndex((current) => {
      if (current === index) return 0
      return current > index ? current - 1 : current
    })
  }

  const add = () => {
    if (sources.length >= MAX_COMPARE_SOURCES) return
    const used = new Set(sources.map((source) => source.selection))
    const nextDoc = docs.find((doc) => !used.has(`doc:${doc.id}`))
    setSources((current) => [
      ...current,
      nextDoc ? { selection: `doc:${nextDoc.id}`, url: '' } : { selection: 'url', url: '' },
    ])
  }

  const swap = () => setSources((current) => [current[1], current[0]])

  const ready =
    sources.length >= 2 &&
    sources.every(
      (source) =>
        source.selection && (source.selection !== 'url' || source.url.trim().length > 0),
    )

  return (
    <Modal
      title="Compare files"
      subtitle="Choose up to four sources. One is the reference; every other column is compared against it."
      onClose={onCancel}
      width={880}
      className="compare-picker-modal"
      footer={
        <>
          {sources.length === 2 ? (
            <button className="btn ghost" onClick={swap}>
              Swap sides
            </button>
          ) : null}
          <span className="modal-foot-spacer" />
          <button className="btn ghost" onClick={onCancel}>
            Cancel
          </button>
          <button className="btn primary" disabled={!ready} onClick={() => onCompare(sources, referenceIndex)}>
            Compare
          </button>
        </>
      }
    >
      <div className="compare-picker">
        {sources.map((source, index) => (
          <SourceCard
            key={index}
            index={index}
            source={source}
            files={files}
            docs={docs}
            reference={sources.length > 2 && index === referenceIndex}
            removable={sources.length > 2}
            onChange={(next) => update(index, next)}
            onRemove={() => remove(index)}
            onReference={() => setReferenceIndex(index)}
          />
        ))}
        {sources.length < MAX_COMPARE_SOURCES ? (
          <button className="add-source-card" type="button" onClick={add}>
            <IconPlus size={18} />
            <strong>Add source</strong>
            <small>Compare up to {MAX_COMPARE_SOURCES} files</small>
          </button>
        ) : null}
      </div>
    </Modal>
  )
}
