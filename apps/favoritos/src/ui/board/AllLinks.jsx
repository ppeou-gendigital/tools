// The landing page: every link once, in one column, three lines to a row. The
// tags are a line inside the row rather than a column, which is what keeps the
// list readable at the popup's 800px and on a narrow tab.
//
// Filtering and sorting are in memory: the page already holds the records, and
// allLinks.js is the half that knows what "matches" and "newest" mean.

import { useEffect, useMemo, useState } from 'react'
import { UNTAGGED, allLinksFrom, tagIndexFrom, visitLabel } from './allLinks.js'
import { DEFAULT_DIRECTION, SORT_LABEL } from './tagLinks.js'
import { Favicon } from './Favicon.jsx'
import { Icon } from './icons.jsx'
import { RowMenu } from './RowMenu.jsx'
import { TagSheet } from './TagSheet.jsx'

const SORT_OPTIONS = [
  ['added', 'desc', `${SORT_LABEL.added} · newest`],
  ['added', 'asc', `${SORT_LABEL.added} · oldest`],
  ['name', 'asc', `${SORT_LABEL.name} · A–Z`],
  ['name', 'desc', `${SORT_LABEL.name} · Z–A`],
  ['url', 'asc', `${SORT_LABEL.url} · A–Z`],
  ['url', 'desc', `${SORT_LABEL.url} · Z–A`],
  ['visits', 'desc', `${SORT_LABEL.visits} · most`],
  ['visits', 'asc', `${SORT_LABEL.visits} · fewest`],
]

const linkWord = (count) => `${count} ${count === 1 ? 'link' : 'links'}`

// The Tag select groups by type the way the sheet does; the type filter narrows
// the list to one type's tags.
function groupOptions(options) {
  const groups = []
  for (const option of options) {
    const last = groups[groups.length - 1]
    if (last && last.typeKey === option.typeKey) last.tags.push(option)
    else groups.push({ typeKey: option.typeKey, typeName: option.typeName, tags: [option] })
  }
  return groups
}

function Note({ title, children, action }) {
  return (
    <div className="all-note">
      {title ? <strong>{title}</strong> : null}
      <p>{children}</p>
      {action}
    </div>
  )
}

export function AllLinks({
  api,
  groups,
  bookmarks,
  types = [],
  tags = [],
  status,
  error,
  counts,
  filter,
  onFilter,
  onOpen,
  onRetry,
  onChanged,
}) {
  const [query, setQuery] = useState('')
  const [tagging, setTagging] = useState(null)
  const [deleted, setDeleted] = useState(null)
  const [rowError, setRowError] = useState(null)
  const [rowBusy, setRowBusy] = useState(false)
  const [tagFilter, setTagFilter] = useState('all')
  const [sortKey, setSortKey] = useState('added')
  const [direction, setDirection] = useState(DEFAULT_DIRECTION.added)

  const { options } = useMemo(() => tagIndexFrom(groups), [groups])

  const typeOptions = useMemo(
    () =>
      groups
        .filter((group) => group.kind === 'type')
        .map((group) => ({ key: group.typeKey, name: group.name })),
    [groups],
  )

  const visibleTagOptions = useMemo(
    () => (filter === 'all' ? options : options.filter((option) => option.typeKey === filter)),
    [options, filter],
  )
  const tagGroups = useMemo(() => groupOptions(visibleTagOptions), [visibleTagOptions])

  // A tag filter from another type cannot survive a type change, and a tag
  // whose last link is gone cannot survive a reload; both read as "all tags".
  useEffect(() => {
    if (tagFilter === 'all') return
    if (tagFilter === UNTAGGED) {
      if (filter !== 'all') setTagFilter('all')
      return
    }
    const option = visibleTagOptions.find((candidate) => candidate.key === tagFilter)
    if (!option) setTagFilter('all')
  }, [filter, tagFilter, visibleTagOptions])

  const { rows, total } = useMemo(
    () =>
      allLinksFrom(
        { groups, bookmarks },
        { query, typeKey: filter, tagKey: tagFilter, sortKey, direction },
      ),
    [groups, bookmarks, query, filter, tagFilter, sortKey, direction],
  )

  const filtered = query.trim() !== '' || filter !== 'all' || tagFilter !== 'all'
  const clear = () => {
    setQuery('')
    setTagFilter('all')
    if (filter !== 'all') onFilter('all')
  }

  const changeSort = (value) => {
    const [key, next] = String(value).split(':')
    setSortKey(key)
    setDirection(next === 'asc' ? 'asc' : 'desc')
  }

  // Deleting is a tombstone: the row leaves the list and the toast keeps one
  // restore path. It stays until it is used or dismissed, because the only
  // other copy of the link is the one the user just removed.
  const removeLink = async (row) => {
    setRowBusy(true)
    setRowError(null)
    try {
      await api.bookmarks.delete(row.id)
      setDeleted({ id: row.id, name: row.name })
      await onChanged()
    } catch (cause) {
      setRowError(String(cause?.message ?? cause))
    } finally {
      setRowBusy(false)
    }
  }

  const undoDelete = async () => {
    if (!deleted) return
    setRowBusy(true)
    setRowError(null)
    try {
      await api.bookmarks.restore(deleted.id)
      setDeleted(null)
      await onChanged()
    } catch (cause) {
      setRowError(String(cause?.message ?? cause))
    } finally {
      setRowBusy(false)
    }
  }

  return (
    <main className="all-page" aria-label="All links">
      <div className="all-bar">
        <div className="all-tools">
          <label className="all-search">
            <Icon name="search" size={14} />
            <span className="sr-only">Search links</span>
            <input
              type="search"
              value={query}
              placeholder="Search name, URL or tag"
              spellCheck={false}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>

          {typeOptions.length > 0 && (
            <label className="all-select">
              <span className="sr-only">Filter by type</span>
              <select value={filter} onChange={(event) => onFilter(event.target.value)}>
                <option value="all">All types</option>
                {typeOptions.map((type) => (
                  <option key={type.key} value={type.key}>
                    {type.name}
                  </option>
                ))}
              </select>
            </label>
          )}

          {options.length > 0 && (
            <label className="all-select">
              <span className="sr-only">Filter by tag</span>
              <select
                value={tagFilter}
                disabled={filter !== 'all' && visibleTagOptions.length === 0}
                onChange={(event) => setTagFilter(event.target.value)}
              >
                <option value="all">All tags</option>
                {filter === 'all' && <option value={UNTAGGED}>Untagged</option>}
                {tagGroups.map((group) => (
                  <optgroup key={group.typeKey} label={group.typeName}>
                    {group.tags.map((tag) => (
                      <option key={tag.key} value={tag.key}>
                        {tag.label}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </label>
          )}

          <label className="all-select all-sort">
            <span className="sr-only">Sort links</span>
            <select value={`${sortKey}:${direction}`} onChange={(event) => changeSort(event.target.value)}>
              {SORT_OPTIONS.map(([key, dir, label]) => (
                <option key={`${key}:${dir}`} value={`${key}:${dir}`}>
                  {label}
                </option>
              ))}
            </select>
          </label>

          <span className="all-count" aria-live="polite">
            {rows.length === total ? linkWord(total) : `${rows.length} of ${linkWord(total)}`}
          </span>

          {filtered && (
            <button type="button" className="row-action all-clear" onClick={clear}>
              Clear
            </button>
          )}
        </div>
      </div>

      <div className="all-scroll">
        {status === 'loading' && (
          <Note title="Loading your links…">
            Reading the local database.
          </Note>
        )}

        {status === 'error' && (
          <div className="all-note" role="alert">
            <strong>The links could not be read.</strong>
            <p>{String(error?.message ?? error ?? 'Unknown storage error')}</p>
            <button type="button" className="note-action" onClick={onRetry}>
              Try again
            </button>
          </div>
        )}

        {status === 'ready' && total === 0 && (
          <div className="all-note">
            <strong>Nothing saved yet.</strong>
            <p>
              Right-click any page or link → <code>Favoritos</code> →{' '}
              <code>Add page to Favoritos</code>. It lands here, and in Untagged on the
              Types &amp; tags board, until you tag it.
            </p>
            <button type="button" className="note-action" onClick={onRetry}>
              Refresh
            </button>
          </div>
        )}

        {status === 'ready' && total > 0 && rows.length === 0 && (
          <div className="all-note">
            <strong>No links match.</strong>
            <p>
              {counts.tags === 0
                ? 'This store has no tags yet.'
                : 'Try another search, or clear the type and tag filters.'}
            </p>
            <button type="button" className="note-action" onClick={clear}>
              Clear filters
            </button>
          </div>
        )}

        {rows.length > 0 && (
          <ul className="all-list">
            {rows.map((row) => {
              const tagTitle = row.tags.length
                ? row.tags.map((tag) => `${tag.typeKey}:${tag.label}`).join(' · ')
                : 'No visible tag'
              return (
                <li key={row.id} className="all-row">
                  <button type="button" className="all-item" onClick={() => onOpen(row.id, row.url)}>
                    <span className="all-top">
                      <Favicon className="all-mono" url={row.url} fallback={row.monogram} />
                      <span className="all-name">{row.name}</span>
                      <span className="all-open" aria-hidden="true">
                        <Icon name="external" size={13} />
                      </span>
                    </span>
                    <span className="all-url" title={row.url}>
                      {row.url}
                    </span>
                    <span className="all-meta">
                      <span className="all-tags" title={tagTitle}>
                        {row.tags.length > 0 ? (
                          row.tags.map((tag) => (
                            <span className="all-tag" key={tag.key}>
                              <span className="all-tag-type">{tag.typeKey}</span>:{tag.label}
                            </span>
                          ))
                        ) : (
                          <span className="all-tag all-tag-untagged">untagged</span>
                        )}
                      </span>
                      <span className="all-facts">
                        {visitLabel(row.openCount)} · added {row.addedLabel}
                      </span>
                    </span>
                  </button>

                  <RowMenu
                    row={row}
                    onEditTags={(target) => setTagging(target)}
                    onDelete={(target) => void removeLink(target)}
                  />
                </li>
              )
            })}
          </ul>
        )}
      </div>

      {rowError ? (
        <div className="all-toast" data-tone="error" role="alert">
          <span>{rowError}</span>
          <button
            type="button"
            className="all-toast-close"
            aria-label="Dismiss the error"
            onClick={() => setRowError(null)}
          >
            <Icon name="close" size={13} />
          </button>
        </div>
      ) : deleted ? (
        <div className="all-toast" role="status">
          <span>Deleted “{deleted.name}”.</span>
          <button
            type="button"
            className="all-toast-action"
            onClick={() => void undoDelete()}
            disabled={rowBusy}
          >
            Undo
          </button>
          <button
            type="button"
            className="all-toast-close"
            aria-label="Dismiss"
            onClick={() => setDeleted(null)}
          >
            <Icon name="close" size={13} />
          </button>
        </div>
      ) : null}

      {tagging && (
        <TagSheet
          api={api}
          types={types}
          tags={tags}
          bookmarks={bookmarks}
          selectedIds={[tagging.id]}
          onClose={() => setTagging(null)}
          onChanged={onChanged}
        />
      )}
    </main>
  )
}
