import { useEffect, useRef, useState } from 'react'
import { IconSearch, IconX } from '@tabler/icons-react'
import { buildSearchRegex, findMatches } from '../../../lib/search.js'
import { searchInWorkspace } from '../../../platform/search.js'

export function FindPanel({ workspace, prefs, openDocs, onClose, onOpenMatch }) {
  const [query, setQuery] = useState('')
  const [options, setOptions] = useState({
    caseSensitive: prefs.search.caseSensitive,
    wholeWord: prefs.search.wholeWord,
    regex: prefs.search.regex,
    include: prefs.search.include,
    exclude: prefs.search.exclude,
  })
  const [showFilters, setShowFilters] = useState(false)
  const [results, setResults] = useState([])
  const [meta, setMeta] = useState(null)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const abortRef = useRef(null)
  const runTokenRef = useRef(0)

  useEffect(() => () => abortRef.current?.abort(), [])

  const update = (patch) => setOptions((current) => ({ ...current, ...patch }))

  const run = async (event) => {
    event?.preventDefault()
    if (!query.trim()) return
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller
    const token = (runTokenRef.current += 1)
    setError(null)
    setResults([])
    setMeta({ scanned: 0, matches: 0 })
    setBusy(true)

    try {
      if (workspace?.handle) {
        const outcome = await searchInWorkspace(workspace.handle, {
          query,
          regex: options.regex,
          caseSensitive: options.caseSensitive,
          wholeWord: options.wholeWord,
          include: options.include,
          exclude: options.exclude,
          ignores: prefs.ignores,
          maxFileSize: prefs.search.maxFileSize,
          maxResults: prefs.search.maxResults,
          signal: controller.signal,
          onProgress: ({ count }) => {
            if (token === runTokenRef.current && count % 20 === 0) {
              setMeta((current) => ({ ...current, scanned: count }))
            }
          },
          onResult: (entry, stats) => {
            if (token !== runTokenRef.current) return
            setResults((current) => [...current, entry])
            setMeta((current) => ({ ...current, matches: stats.totalMatches, scanned: stats.filesScanned }))
          },
        })
        if (token === runTokenRef.current) setMeta({ scanned: outcome.filesScanned, matches: outcome.totalMatches })
      } else {
        const pattern = buildSearchRegex(query, options)
        const found = []
        for (const doc of openDocs) {
          const matches = findMatches(doc.text, pattern, { maxMatches: 200 })
          if (matches.length) found.push({ path: doc.path || doc.name, name: doc.name, docId: doc.id, matches })
        }
        if (token !== runTokenRef.current) return
        setResults(found)
        setMeta({
          scanned: openDocs.length,
          matches: found.reduce((total, entry) => total + entry.matches.length, 0),
        })
      }
    } catch (caught) {
      if (token === runTokenRef.current) setError(caught.message)
    } finally {
      if (token === runTokenRef.current) setBusy(false)
    }
  }

  if (!workspace && !openDocs.length) {
    return (
      <section className="find-panel">
        <header className="panel-head">
          <span>Search</span>
          <button className="icon-btn small" onClick={onClose} aria-label="Close search">
            <IconX size={14} />
          </button>
        </header>
        <p className="panel-empty">Open a folder to search across files.</p>
      </section>
    )
  }

  return (
    <section className="find-panel">
      <header className="panel-head">
        <span>Search{workspace ? ` in ${workspace.name}` : ' open files'}</span>
        <button className="icon-btn small" onClick={onClose} aria-label="Close search">
          <IconX size={14} />
        </button>
      </header>
      <form className="find-form" onSubmit={run}>
        <div className="find-row">
          <input
            autoFocus
            name="find-query"
            value={query}
            placeholder="Find in files"
            onChange={(event) => setQuery(event.target.value)}
          />
          <button className="icon-btn" type="submit" title="Search" aria-label="Search" disabled={busy || !query}>
            <IconSearch size={15} />
          </button>
        </div>
        <div className="find-toggles">
          <button
            type="button"
            className={`toggle ${options.caseSensitive ? 'on' : ''}`}
            title="Match case"
            onClick={() => update({ caseSensitive: !options.caseSensitive })}
          >
            Aa
          </button>
          <button
            type="button"
            className={`toggle ${options.wholeWord ? 'on' : ''}`}
            title="Whole word"
            onClick={() => update({ wholeWord: !options.wholeWord })}
          >
            ab
          </button>
          <button
            type="button"
            className={`toggle ${options.regex ? 'on' : ''}`}
            title="Regular expression"
            onClick={() => update({ regex: !options.regex })}
          >
            .*
          </button>
          <button
            type="button"
            className={`link-btn ${showFilters ? 'open' : ''}`}
            onClick={() => setShowFilters((value) => !value)}
          >
            Filters
          </button>
        </div>
        {showFilters ? (
          <div className="find-filters">
            <label>
              include
              <input
                name="find-include"
                value={options.include}
                placeholder="*.js, src/**"
                onChange={(event) => update({ include: event.target.value })}
              />
            </label>
            <label>
              exclude
              <input
                name="find-exclude"
                value={options.exclude}
                placeholder="*.min.js, dist/**"
                onChange={(event) => update({ exclude: event.target.value })}
              />
            </label>
          </div>
        ) : null}
        {null}
        <p className="find-status">
          {busy ? <span className="spinner" /> : null}
          {error ? (
            <span className="error">{error}</span>
          ) : meta ? (
            <span>
              {meta.matches} matches · {meta.scanned} files
            </span>
          ) : (
            <span>Press Enter to search</span>
          )}
          {busy ? (
            <button type="button" className="link-btn" onClick={() => abortRef.current?.abort()}>
              Cancel
            </button>
          ) : null}
          {busy ? (
            <button type="button" className="link-btn" onClick={() => abortRef.current?.abort()}>
              Cancel
            </button>
          ) : null}
        </p>
      </form>
      <div className="find-results">
        {!results.length && !busy ? (
          <p className="panel-empty">{meta ? 'No matches.' : 'Results appear here.'}</p>
        ) : null}
        {results.map((entry) => (
          <div className="find-file" key={entry.path}>
            <div className="find-file-head" title={entry.path}>
              <strong>{entry.name}</strong>
              <span>{entry.matches.length}</span>
            </div>
            {entry.matches.slice(0, 12).map((match) => (
              <button
                className="find-match"
                key={`${entry.path}:${match.line}:${match.column}`}
                onClick={() => onOpenMatch(entry, match)}
                title={`${entry.path}:${match.line}`}
              >
                <span className="find-line">{match.line}</span>
                <span className="find-preview">{match.preview.trim() || ' '}</span>
              </button>
            ))}
            {entry.matches.length > 12 ? (
              <p className="find-more">{entry.matches.length - 12} more in this file</p>
            ) : null}
          </div>
        ))}
      </div>
    </section>
  )
}
