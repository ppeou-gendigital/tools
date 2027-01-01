import { useMemo, useState } from 'react'
import {
  IconArrowsExchange,
  IconClipboard,
  IconCopy,
  IconPlus,
  IconStar,
  IconStarFilled,
  IconX,
} from '@tabler/icons-react'
import { newId } from '../../../lib/ids.js'
import {
  CASE,
  CHANGED,
  MAX_URL_COLUMNS,
  NOT_IN_REF,
  ONLY_REF,
  ORDER,
  SAME,
  URL_COMPARE_DEFAULTS,
  compareUrlList,
  normaliseUrlRecord,
} from '../../../lib/urlcompare.js'

const STATUS = {
  [SAME]: { label: 'same', tone: 'same' },
  [CHANGED]: { label: 'changed', tone: 'changed' },
  [CASE]: { label: 'case', tone: 'case' },
  [ORDER]: { label: 'order', tone: 'order' },
  [ONLY_REF]: { label: 'only ref', tone: 'only-ref' },
  [NOT_IN_REF]: { label: 'not in ref', tone: 'not-in-ref' },
}

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'differences', label: 'Differences' },
  { id: 'changed', label: 'Changed' },
  { id: 'case', label: 'Case only' },
  { id: 'order', label: 'Order' },
  { id: 'only-ref', label: 'Only in ref' },
  { id: 'not-in-ref', label: 'Not in ref' },
  { id: 'same', label: 'Same' },
]

const COLUMN_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F']

function labelFor(index) {
  return COLUMN_LETTERS[index] ?? String(index + 1)
}

function matchesFilter(row, filter) {
  if (filter === 'all') return true
  if (filter === 'differences') return row.status !== SAME
  return row.status === filter
}

function StatusBadge({ status }) {
  const entry = STATUS[status] ?? STATUS[SAME]
  return <span className={`url-status is-${entry.tone}`}>{entry.label}</span>
}

function Spans({ spans, fallback }) {
  if (!spans || !spans.length) return <>{fallback}</>
  return (
    <>
      {spans.map((span, index) =>
        span.changed ? (
          <mark className="url-mark" key={index}>
            {span.text}
          </mark>
        ) : (
          <span key={index}>{span.text}</span>
        ),
      )}
    </>
  )
}

function cellTone(values) {
  if (!values.length) return 'missing'
  if (values.some((value) => value.status === CHANGED)) return 'changed'
  if (values.some((value) => value.status === CASE)) return 'case'
  if (values.every((value) => value.status === ORDER)) return 'order'
  return 'same'
}

function Cell({ values, present }) {
  if (!present) return <span className="url-none">—</span>
  if (!values.length) return <span className="url-none">—</span>
  return (
    <div className="url-values">
      {values.map((value, index) => (
        <div className="url-value" key={index}>
          {value.flag ? <span className="url-flag">flag</span> : null}
          {value.text === '' ? (
            <span className="url-none">empty</span>
          ) : (
            <Spans spans={value.spans} fallback={value.text ?? ''} />
          )}
        </div>
      ))}
    </div>
  )
}

function ParamTable({ rows, columns, referenceIndex, caption }) {
  if (!rows.length) return null
  return (
    <section className="url-diff-section">
      {caption ? <h3 className="url-diff-section-title">{caption}</h3> : null}
      <table className="url-table">
        <thead>
          <tr>
            <th className="url-col-key">Parameter</th>
            {columns.map((column, index) => (
              <th className="url-col-value" key={column.id}>
                {labelFor(index)}
                {index === referenceIndex ? <span className="url-ref-mark"> ★</span> : null}
              </th>
            ))}
            <th className="url-col-status" />
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key} className={`url-row status-${row.status}`}>
              <td className="url-col-key">
                <span className="url-key">{row.key}</span>
                {row.duplicate ? (
                  <span className="url-chip" title={`Values per column: ${row.counts.join(', ')}`}>
                    ×{Math.max(...row.counts)}
                  </span>
                ) : null}
                {row.distinct > 1 && row.distinct > 2 ? (
                  <span className="url-chip" title={`${row.distinct} distinct values`}>
                    {row.distinct} values
                  </span>
                ) : null}
              </td>
              {columns.map((column, index) => (
                <td
                  className={`url-col-value cell-${cellTone(row.cells[index] ?? [])}`}
                  key={column.id}
                >
                  <Cell values={row.cells[index] ?? []} present={row.present[index]} />
                </td>
              ))}
              <td className="url-col-status">
                <StatusBadge status={row.status} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}

export function UrlDiffView({ spec, onChange, onClose }) {
  const [filter, setFilter] = useState('all')
  const [copied, setCopied] = useState('')

  const record = useMemo(() => normaliseUrlRecord(spec), [spec])
  const urls = record.urls ?? []
  const referenceIndex = Math.min(Math.max(0, record.referenceIndex ?? 0), Math.max(0, urls.length - 1))
  const options = record.options ?? URL_COMPARE_DEFAULTS

  const result = useMemo(
    () => compareUrlList(urls.map((entry) => entry.text), referenceIndex, options),
    [urls, referenceIndex, options],
  )

  const setUrls = (next) => onChange({ urls: next })
  const setText = (id, text) =>
    setUrls(urls.map((entry) => (entry.id === id ? { ...entry, text } : entry)))
  const setReference = (index) => onChange({ referenceIndex: index })
  const setOption = (patch) => onChange({ options: { ...options, ...patch } })

  const addUrl = () => {
    if (urls.length >= MAX_URL_COLUMNS) return
    setUrls([...urls, { id: newId('url'), text: '' }])
  }

  const removeUrl = (index) => {
    if (urls.length <= 2) return
    const next = urls.filter((_, at) => at !== index)
    let nextReference = referenceIndex
    if (index < referenceIndex) nextReference = referenceIndex - 1
    if (index === referenceIndex) nextReference = 0
    onChange({ urls: next, referenceIndex: Math.min(nextReference, next.length - 1) })
  }

  const swap = () => onChange({ urls: [urls[1], urls[0]], referenceIndex: 0 })

  const rows = result.rows.filter((row) => matchesFilter(row, filter))
  const columns = urls

  async function copy(key, text) {
    if (!text) return
    try {
      await navigator.clipboard.writeText(text)
      setCopied(key)
      window.setTimeout(() => setCopied(''), 1400)
    } catch {
      // Clipboard access can be denied; the field can still be selected.
    }
  }

  async function pasteInto(id) {
    try {
      const text = await navigator.clipboard.readText()
      if (text) setText(id, text.trim())
    } catch {
      // Ignore a denied clipboard read; typing still works.
    }
  }

  const summary = result.summary
  const differs =
    summary.changed + summary.case + summary.onlyReference + summary.notInReference + summary.order

  return (
    <div className="url-diff">
      <div className="url-diff-bar">
        <div className="url-diff-fields">
          {urls.map((entry, index) => (
            <label
              className={`url-field ${index === referenceIndex ? 'is-reference' : ''}`}
              key={entry.id}
            >
              <button
                type="button"
                className={`url-ref ${index === referenceIndex ? 'active' : ''}`}
                title={
                  index === referenceIndex
                    ? 'Reference column: every other column is compared against this URL'
                    : 'Use this URL as the reference'
                }
                aria-pressed={index === referenceIndex}
                onClick={() => setReference(index)}
              >
                {index === referenceIndex ? <IconStarFilled size={13} /> : <IconStar size={13} />}
              </button>
              <span className="url-field-label">{labelFor(index)}</span>
              <input
                value={entry.text}
                onChange={(event) => setText(entry.id, event.target.value)}
                placeholder="https://… or /path?x=1"
                spellCheck={false}
                autoComplete="off"
                aria-label={`URL ${labelFor(index)}`}
                autoFocus={!entry.text && urls.every((url) => !url.text)}
              />
              <button
                className="btn ghost url-mini"
                title={`Paste into ${labelFor(index)}`}
                onClick={() => void pasteInto(entry.id)}
              >
                <IconClipboard size={13} />
              </button>
              {urls.length > 2 ? (
                <button
                  className="btn ghost url-mini"
                  title={`Remove ${labelFor(index)}`}
                  onClick={() => removeUrl(index)}
                >
                  <IconX size={13} />
                </button>
              ) : null}
            </label>
          ))}

          {urls.length < MAX_URL_COLUMNS ? (
            <button
              className="btn ghost url-mini url-add"
              title={`Add a URL (up to ${MAX_URL_COLUMNS})`}
              onClick={addUrl}
            >
              <IconPlus size={13} /> URL
            </button>
          ) : null}

          {urls.length === 2 ? (
            <button className="btn ghost url-mini" title="Swap A and B" onClick={swap}>
              <IconArrowsExchange size={14} />
            </button>
          ) : null}
          <button className="btn ghost url-mini" title="Close comparison" onClick={onClose}>
            <IconX size={14} />
          </button>
        </div>

        <div className="url-diff-toggles">
          <label className="url-toggle">
            <input
              type="checkbox"
              checked={options.sortParams !== false}
              onChange={(event) => setOption({ sortParams: event.target.checked })}
            />
            Sort
          </label>
          <label className="url-toggle">
            <input
              type="checkbox"
              checked={options.ignoreOrder !== false}
              onChange={(event) => setOption({ ignoreOrder: event.target.checked })}
            />
            Ignore order
          </label>
          <label className="url-toggle">
            <input
              type="checkbox"
              checked={Boolean(options.ignoreCase)}
              onChange={(event) => setOption({ ignoreCase: event.target.checked })}
            />
            Ignore case
          </label>
          <label className="url-toggle">
            <input
              type="checkbox"
              checked={options.decode !== false}
              onChange={(event) => setOption({ decode: event.target.checked })}
            />
            Decode
          </label>
          <input
            className="url-ignore-input"
            value={options.ignoreParams ?? ''}
            onChange={(event) => setOption({ ignoreParams: event.target.value })}
            placeholder="ignore: utm_*, gclid"
            title="Comma or space separated names; * matches any characters"
            aria-label="Ignore parameters matching"
          />
        </div>
      </div>

      {result.empty ? (
        <div className="url-diff-empty">
          <p>
            Paste a URL into each column. They are compared as text against the starred reference —
            nothing is fetched.
          </p>
          <p className="url-diff-hint">
            Parameters are split by hand, so duplicate keys, empty values, encoding and case
            differences stay visible instead of being normalised away. Up to {MAX_URL_COLUMNS} URLs,
            one reference.
          </p>
        </div>
      ) : (
        <>
          <div className="url-diff-summary">
            <strong>{summary.total}</strong> params
            <span className={`url-count ${summary.changed ? 'is-hot' : ''}`}>
              {summary.changed} changed
            </span>
            <span className={`url-count ${summary.case ? 'is-warm' : ''}`}>
              {summary.case} case
            </span>
            <span className={`url-count ${summary.onlyReference ? 'is-hot' : ''}`}>
              {summary.onlyReference} only in ref
            </span>
            <span className={`url-count ${summary.notInReference ? 'is-hot' : ''}`}>
              {summary.notInReference} not in ref
            </span>
            {summary.order ? (
              <span className="url-count is-warm" title="Same parameters in a different sequence">
                order differs
              </span>
            ) : null}
            {summary.duplicates ? (
              <span className="url-count">{summary.duplicates} duplicated</span>
            ) : null}
            {result.ignored ? <span className="url-count">{result.ignored} ignored</span> : null}
            <span className="url-summary-result">
              {differs ? `${differs} difference${differs === 1 ? '' : 's'}` : 'identical parameters'}
            </span>
            <span className="url-summary-spacer" />
            {columns.map((column, index) => (
              <button
                key={column.id}
                className="btn ghost url-mini"
                title={`Copy ${labelFor(index)} with sorted parameters${
                  index === referenceIndex ? '' : ' — shift-click for changed only'
                }`}
                onClick={(event) =>
                  void copy(
                    `copy-${column.id}`,
                    event.shiftKey
                      ? result.changedQuery[index]
                      : result.canonical[index],
                  )
                }
              >
                <IconCopy size={13} />{' '}
                {copied === `copy-${column.id}` ? 'Copied' : labelFor(index)}
              </button>
            ))}
          </div>

          <div className="url-diff-filters">
            {FILTERS.map((entry) => (
              <button
                key={entry.id}
                className={`url-filter ${filter === entry.id ? 'active' : ''}`}
                onClick={() => setFilter(entry.id)}
              >
                {entry.label}
              </button>
            ))}
          </div>

          <div className="url-diff-body">
            {result.components.some((component) => component.status !== SAME) ? (
              <section className="url-diff-section">
                <h3 className="url-diff-section-title">Address</h3>
                <table className="url-table url-table-components">
                  <tbody>
                    {result.components
                      .filter(
                        (component) =>
                          component.status !== SAME || component.values.some(Boolean),
                      )
                      .map((component) => (
                        <tr
                          key={component.id}
                          className={`url-row status-${component.status}`}
                        >
                          <th scope="row" className="url-col-key">
                            {component.label}
                          </th>
                          {component.values.map((value, index) => (
                            <td
                              className={`url-col-value cell-${
                                component.statuses[index] === SAME ? 'same' : component.statuses[index]
                              }`}
                              key={columns[index]?.id ?? index}
                            >
                              {value ? (
                                <Spans spans={component.spans?.[index]} fallback={value} />
                              ) : (
                                <span className="url-none">—</span>
                              )}
                            </td>
                          ))}
                          <td className="url-col-status">
                            <StatusBadge status={component.status} />
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </section>
            ) : null}

            {rows.length ? (
              <ParamTable
                rows={rows}
                columns={columns}
                referenceIndex={referenceIndex}
                caption={`Parameters (${rows.length})`}
              />
            ) : (
              <p className="url-diff-note">No parameters match this filter.</p>
            )}

            {result.fragmentRows.length ? (
              <ParamTable
                rows={result.fragmentRows.filter((row) => matchesFilter(row, filter))}
                columns={columns}
                referenceIndex={referenceIndex}
                caption={`Fragment parameters (${result.fragmentRows.length})`}
              />
            ) : null}

            {result.parsed.some((entry) => entry.text && !entry.isAbsolute) ? (
              <p className="url-diff-note">
                Columns without a host are compared as written (relative URLs).
              </p>
            ) : null}
          </div>
        </>
      )}
    </div>
  )
}
