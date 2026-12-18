// One tag's links. A tag tile opens this dialog: search over the tag's own
// rows, sort by the four facts a bookmark keeps, and tick rows to tag them in
// bulk. The table is the only selection surface now; the board itself has no
// select mode.
//
// The rows are derived from the records the page already holds, so a keystroke
// is instant and a tag write only has to ask the page to re-read once.

import { useEffect, useMemo, useRef, useState } from 'react'
import {
  DEFAULT_DIRECTION,
  SORT_KEYS,
  SORT_LABEL,
  linkRows,
} from './tagLinks.js'
import { TagSheet } from './TagSheet.jsx'
import { Icon } from './icons.jsx'

const linkWord = (count) => `${count} ${count === 1 ? 'link' : 'links'}`

function SortHeading({ columnKey, className, sortKey, direction, onSort }) {
  const active = sortKey === columnKey
  return (
    <th
      scope="col"
      aria-sort={active ? (direction === 'asc' ? 'ascending' : 'descending') : 'none'}
      className={className}
    >
      <button
        type="button"
        className="links-sort"
        data-active={active || undefined}
        title={`Sort by ${SORT_LABEL[columnKey].toLowerCase()}${active ? (direction === 'asc' ? ', ascending' : ', descending') : ''}`}
        onClick={() => onSort(columnKey)}
      >
        <span>{SORT_LABEL[columnKey]}</span>
        <span className="links-sort-mark">
          <Icon name={active ? (direction === 'asc' ? 'up' : 'down') : 'sort'} size={12} />
        </span>
      </button>
    </th>
  )
}

export function TagLinks({
  api,
  group,
  tile,
  bookmarks = [],
  types = [],
  tags = [],
  onOpen,
  onChanged,
  onClose,
}) {
  const [query, setQuery] = useState('')
  const [sortKey, setSortKey] = useState('added')
  const [direction, setDirection] = useState(DEFAULT_DIRECTION.added)
  const [selected, setSelected] = useState(() => new Set())
  const [sheetOpen, setSheetOpen] = useState(false)
  const searchRef = useRef(null)
  const allRef = useRef(null)

  const rows = useMemo(
    () => linkRows({ bookmarks, ids: tile.bookmarkIds, query, sortKey, direction }),
    [bookmarks, tile.bookmarkIds, query, sortKey, direction],
  )

  // A tag write can move a row out of this tag. Drop it from the selection
  // rather than letting "Tag…" act on a link that is no longer in the table.
  useEffect(() => {
    const valid = new Set(tile.bookmarkIds)
    setSelected((current) => {
      const next = new Set()
      let changed = false
      for (const id of current) {
        if (valid.has(id)) next.add(id)
        else changed = true
      }
      return changed ? next : current
    })
  }, [tile.bookmarkIds])

  useEffect(() => {
    searchRef.current?.focus()
  }, [])

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key !== 'Escape' || sheetOpen) return
      event.stopPropagation()
      onClose()
    }
    document.addEventListener('keydown', onKeyDown, true)
    return () => document.removeEventListener('keydown', onKeyDown, true)
  }, [onClose, sheetOpen])

  const allVisible = rows.length > 0 && rows.every((row) => selected.has(row.id))
  const someVisible = rows.some((row) => selected.has(row.id))

  useEffect(() => {
    if (allRef.current) allRef.current.indeterminate = someVisible && !allVisible
  }, [allVisible, someVisible])

  const sortBy = (key) => {
    if (!SORT_KEYS.includes(key)) return
    if (key === sortKey) {
      setDirection((current) => (current === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortKey(key)
      setDirection(DEFAULT_DIRECTION[key])
    }
  }

  const toggleAll = () => {
    const visible = rows.map((row) => row.id)
    setSelected((current) => {
      const next = new Set(current)
      if (allVisible) for (const id of visible) next.delete(id)
      else for (const id of visible) next.add(id)
      return next
    })
  }

  const toggleOne = (id) => {
    setSelected((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const open = (row) => {
    void onOpen(row.id, row.url)
  }

  const title = `${group.name} · ${tile.label}`
  const count = query.trim() ? `${rows.length} of ${linkWord(tile.count)}` : linkWord(tile.count)

  return (
    <>
      <div className="links-veil" onMouseDown={onClose}>
        <div
          className="links"
          role="dialog"
          aria-modal="true"
          aria-labelledby="links-title"
          onMouseDown={(event) => event.stopPropagation()}
        >
          <header className="links-head">
            <div className="links-heading">
              <p className="links-eyebrow">{group.name}</p>
              <h2 className="links-title" id="links-title">
                {tile.label}
              </h2>
              <p className="links-sub">{count}</p>
            </div>
            <button
              type="button"
              className="icon-btn"
              aria-label="Close the link list"
              title="Close"
              onClick={onClose}
            >
              <Icon name="close" />
            </button>
          </header>

          <div className="links-tools">
            <label className="links-search">
              <Icon name="search" size={14} />
              <span className="sr-only">Search these links</span>
              <input
                ref={searchRef}
                type="search"
                value={query}
                placeholder="Search name, URL or description"
                spellCheck={false}
                onChange={(event) => setQuery(event.target.value)}
              />
            </label>
  
            {selected.size > 0 && (
              <div className="links-picked" role="status">
                <span className="links-picked-count">
                  {selected.size} selected
                </span>
                <button type="button" className="row-action" onClick={() => setSelected(new Set())}>
                  Clear
                </button>
                <button type="button" className="btn btn-primary" onClick={() => setSheetOpen(true)}>
                  Tag…
                </button>
              </div>
            )}
          </div>
  
          <div className="links-body">
            {rows.length === 0 ? (
              <div className="links-empty">
                {query.trim() ? (
                  <>
                    <strong>No links match “{query.trim()}”.</strong>
                    <p>The search looks at the name, the URL and the description.</p>
                  </>
                ) : (
                  <>
                    <strong>This tag holds no links.</strong>
                    <p>Tag a link on the board and it will land here.</p>
                  </>
                )}
              </div>
            ) : (
              <table className="links-table">
                <colgroup>
                  <col className="col-check" />
                  <col className="col-name" />
                  <col className="col-url" />
                  <col className="col-visits" />
                  <col className="col-added" />
                </colgroup>
                <thead>
                  <tr>
                    <th scope="col" className="links-check">
                      <input
                        ref={allRef}
                        type="checkbox"
                        checked={allVisible}
                        aria-label="Select every link shown"
                        onChange={toggleAll}
                      />
                    </th>
                    <SortHeading columnKey="name" className="links-name-head" sortKey={sortKey} direction={direction} onSort={sortBy} />
                    <SortHeading columnKey="url" className="links-url-head" sortKey={sortKey} direction={direction} onSort={sortBy} />
                    <SortHeading columnKey="visits" className="links-num" sortKey={sortKey} direction={direction} onSort={sortBy} />
                    <SortHeading columnKey="added" className="links-added" sortKey={sortKey} direction={direction} onSort={sortBy} />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => {
                    const picked = selected.has(row.id)
                    return (
                      <tr
                        key={row.id}
                        className="links-row"
                        data-selected={picked || undefined}
                        tabIndex={0}
                        aria-label={`Open ${row.name} in a new tab`}
                        onClick={() => open(row)}
                        onKeyDown={(event) => {
                          if (event.target !== event.currentTarget) return
                          if (event.key !== 'Enter' && event.key !== ' ') return
                          event.preventDefault()
                          open(row)
                        }}
                      >
                        <td className="links-check" onClick={(event) => event.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={picked}
                            aria-label={`Select ${row.name}`}
                            onChange={() => toggleOne(row.id)}
                          />
                        </td>
                        <td className="links-name-cell">
                          <span className="links-name">
                            <span className="links-mono" aria-hidden="true">
                              {row.monogram}
                            </span>
                            <span className="links-name-text" title={row.name}>
                              {row.name}
                            </span>
                          </span>
                        </td>
                        <td className="links-url-cell">
                          <span className="links-url" title={row.url}>
                            {row.url}
                          </span>
                        </td>
                        <td className="links-num">{row.openCount}</td>
                        <td className="links-added" title={row.addedAt}>
                          {row.addedLabel}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>

      {sheetOpen && (
        <TagSheet
          api={api}
          types={types}
          tags={tags}
          bookmarks={bookmarks}
          selectedIds={[...selected]}
          onClose={() => setSheetOpen(false)}
          onChanged={onChanged}
        />
      )}
    </>
  )
}
