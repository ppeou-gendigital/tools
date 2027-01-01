import { useState } from 'react'
import { IconPlus, IconX } from '@tabler/icons-react'
import { Modal } from './Dialog.jsx'
import { MAX_COMPARE_SOURCES } from '../../../lib/multidiff.js'
import { parseCurl } from '../../../lib/curl.js'
import { docPathLabel } from '../../../lib/docPath.js'
import { tabsSupported } from '../../../platform/tabs.js'

const EMPTY_REQUEST = { method: 'GET', headers: '', body: '' }

function normalizeSource(value, fallback) {
  const selection = value?.selection ?? fallback
  return {
    url: '',
    fetchMode: 'browser',
    tabExtract: 'dom',
    tabId: null,
    request: { ...EMPTY_REQUEST },
    ...value,
    selection,
    request: { ...EMPTY_REQUEST, ...(value?.request ?? {}) },
  }
}

function SourceCard({
  index,
  source,
  onChange,
  onRemove,
  removable,
  reference,
  onReference,
  files,
  docs,
  workspaces = [],
  tabs,
}) {
  const [curlError, setCurlError] = useState('')
  const id = `compare-source-${index}`
  const isUrl = source.selection === 'url'
  const isTab = source.selection === 'tab'
  const method = source.request?.method ?? 'GET'
  const captured = source.capturedText != null

  const pasteCurl = async () => {
    setCurlError('')
    try {
      const text = await navigator.clipboard.readText()
      if (!text.trim()) throw new Error('The clipboard is empty')
      const request = parseCurl(text)
      onChange({
        ...source,
        selection: 'url',
        url: request.url,
        fetchMode: source.fetchMode ?? 'browser',
        request: { method: request.method, headers: request.headers, body: request.body },
      })
    } catch (error) {
      setCurlError(error.message)
    }
  }

  return (
    <div className={`compare-source-card ${reference ? 'is-reference' : ''}`}>
      <header className="source-card-head">
        <span className="picker-label">File {index + 1}</span>
        <div className="source-card-actions">
          {removable ? (
            <label className="reference-choice">
              <input type="radio" name="compare-reference" checked={reference} onChange={onReference} />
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
                  {docPathLabel(doc, workspaces) === doc.name
                    ? doc.name
                    : `${doc.name} — ${docPathLabel(doc, workspaces)}`}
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
          <optgroup label="Browser and network">
            {tabsSupported() ? <option value="tab">Open browser tab…</option> : null}
            <option value="url">Remote URL…</option>
            <option value="clipboard">Clipboard text</option>
          </optgroup>
        </select>

        {isTab ? (
          <>
            <label htmlFor={`${id}-tab`}>Open tab</label>
            <select
              id={`${id}-tab`}
              name={`${id}-tab`}
              value={source.tabId ?? ''}
              onChange={(event) =>
                onChange({
                  ...source,
                  tabId: event.target.value ? Number(event.target.value) : null,
                  capturedText: undefined,
                })
              }
            >
              <option value="">Choose a tab…</option>
              {tabs.map((tab) => (
                <option value={tab.id} key={tab.id}>
                  {tab.title} — {tab.url}
                </option>
              ))}
            </select>
            <label htmlFor={`${id}-extract`}>Read as</label>
            <select
              id={`${id}-extract`}
              name={`${id}-extract`}
              value={source.tabExtract ?? 'dom'}
              onChange={(event) => onChange({ ...source, tabExtract: event.target.value })}
            >
              <option value="dom">Rendered HTML</option>
              <option value="fetch">Page fetch (with session cookies)</option>
            </select>
            <p className="picker-hint">
              {captured
                ? `Already captured: ${source.capturedTitle || source.capturedUrl || 'page'}. The snapshot is used even if the tab closes.`
                : 'The tab must stay open until the comparison is captured.'}
            </p>
          </>
        ) : null}

        {isUrl ? (
          <>
            <label htmlFor={`${id}-url`}>Address</label>
            <input
              id={`${id}-url`}
              name={`${id}-url`}
              value={source.url ?? ''}
              placeholder="https://raw.githubusercontent.com/…"
              onChange={(event) => onChange({ ...source, url: event.target.value })}
            />
            <details className="request-options">
              <summary>
                Request options
                {source.fetchMode === 'local-ops' ? <span className="pill">local-ops</span> : null}
              </summary>
              <div className="request-options-body">
                <div className="request-grid">
                  <label>
                    Fetch via
                    <select
                      name={`${id}-fetch-mode`}
                      value={source.fetchMode ?? 'browser'}
                      onChange={(event) => onChange({ ...source, fetchMode: event.target.value })}
                    >
                      <option value="browser">Browser</option>
                      <option value="local-ops">Local Ops proxy</option>
                    </select>
                  </label>
                  <label>
                    Method
                    <select
                      name={`${id}-method`}
                      value={method}
                      onChange={(event) =>
                        onChange({
                          ...source,
                          request: { ...source.request, method: event.target.value },
                        })
                      }
                    >
                      <option value="GET">GET</option>
                      <option value="POST">POST</option>
                    </select>
                  </label>
                </div>
                <label htmlFor={`${id}-headers`}>Headers</label>
                <textarea
                  id={`${id}-headers`}
                  rows={3}
                  value={source.request?.headers ?? ''}
                  placeholder="accept: application/json&#10;authorization: Bearer …"
                  onChange={(event) =>
                    onChange({ ...source, request: { ...source.request, headers: event.target.value } })
                  }
                />
                {method !== 'GET' ? (
                  <>
                    <label htmlFor={`${id}-body`}>Body</label>
                    <textarea
                      id={`${id}-body`}
                      rows={3}
                      value={source.request?.body ?? ''}
                      onChange={(event) =>
                        onChange({ ...source, request: { ...source.request, body: event.target.value } })
                      }
                    />
                  </>
                ) : null}
                <div className="request-actions">
                  <button type="button" className="btn small" onClick={pasteCurl}>
                    Paste cURL
                  </button>
                  {curlError ? <span className="error small">{curlError}</span> : null}
                </div>
              </div>
            </details>
          </>
        ) : null}

        {!isUrl && !isTab ? (
          <p className="picker-hint">
            {source.selection === 'clipboard'
              ? 'Uses the text currently on your clipboard.'
              : source.selection?.startsWith('file:')
                ? 'Reads the file from the active workspace.'
                : 'Uses the current buffer of the selected tab.'}
          </p>
        ) : null}
      </div>
    </div>
  )
}

export function ComparePicker({
  docs,
  workspaces = [],
  files,
  tabs = [],
  initialLeft,
  initialRight,
  initialSources,
  onCompare,
  onCancel,
}) {
  const [sources, setSources] = useState(() => {
    if (Array.isArray(initialSources) && initialSources.length) {
      const list = initialSources.slice(0, MAX_COMPARE_SOURCES).map((source) => normalizeSource(source))
      while (list.length < 2) {
        const fallback = docs[0] ? `doc:${docs[0].id}` : 'url'
        list.push(normalizeSource(null, fallback))
      }
      return list
    }
    return [
      normalizeSource(initialLeft, docs[0] ? `doc:${docs[0].id}` : 'clipboard'),
      normalizeSource(
        initialRight,
        docs[1] ? `doc:${docs[1].id}` : docs[0] ? `doc:${docs[0].id}` : 'url',
      ),
    ]
  })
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
      normalizeSource(
        nextDoc ? { selection: `doc:${nextDoc.id}` } : { selection: 'url' },
        nextDoc ? `doc:${nextDoc.id}` : 'url',
      ),
    ])
  }

  const swap = () => setSources((current) => [current[1], current[0]])

  const ready =
    sources.length >= 2 &&
    sources.every((source) => {
      if (source.selection === 'url') return Boolean(source.url.trim())
      if (source.selection === 'tab') return Boolean(source.tabId || source.capturedText != null)
      return Boolean(source.selection)
    })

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
            workspaces={workspaces}
            tabs={tabs}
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
