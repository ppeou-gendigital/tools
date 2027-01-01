// The landing page: every link once, in one column, three lines to a row. The
// tags are a line inside the row rather than a column, which is what keeps the
// list readable at the popup's 800px and on a narrow tab.
//
// Filtering and sorting are in memory: the page already holds the records, and
// allLinks.js is the half that knows what "matches" and "newest" mean.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { TITLE_MAX, UNTAGGED, allLinksFrom, renamePatch, tagIndexFrom, visitLabel } from './allLinks.js'
import { DEFAULT_DIRECTION, SORT_LABEL } from './tagLinks.js'
import { planTags } from './picker.js'
import { Favicon } from './Favicon.jsx'
import { Icon } from './icons.jsx'
import { JumpBar } from './JumpBar.jsx'
import { groupRows, pinnedGroupIds, visibleGroups } from './pins.js'
import { PinsStrip } from './PinsStrip.jsx'
import { RowMenu } from './RowMenu.jsx'
import { TagPopover } from './TagPopover.jsx'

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
  jump = null,
  jumpFocus = 0,
  jumpAutoFocus = false,
  onJump,
  onJumpMode,
  onManageRepos,
  pins = null,
  pinScroll = 0,
  onPinScroll,
  onPinToggle,
  pinToggle,
  onManagePins,
  initialQuery = '',
}) {
  const [query, setQuery] = useState(initialQuery ?? '')
  const [tagOpen, setTagOpen] = useState(null)
  const [deleted, setDeleted] = useState(null)
  const [rowError, setRowError] = useState(null)
  const [rowBusy, setRowBusy] = useState(false)
  const [tagFilter, setTagFilter] = useState('all')
  const [sortKey, setSortKey] = useState('added')
  const [direction, setDirection] = useState(DEFAULT_DIRECTION.added)
  const [editing, setEditing] = useState(null)
  const nameRef = useRef(null)
  const editingRef = useRef(null)
  // Escape unmounts the field before the browser can blur it; this flag keeps
  // a blur that arrives anyway from saving the text the user just cancelled.
  const cancelledRef = useRef(false)

  useEffect(() => {
    editingRef.current = editing
  }, [editing])

  // One focus per rename: the draft changes on every keystroke, so the effect
  // keys on the id rather than on the whole editing state.
  useEffect(() => {
    if (!editing) return
    nameRef.current?.focus()
    nameRef.current?.select()
  }, [editing?.id])

  const { options } = useMemo(() => tagIndexFrom(groups), [groups])

  // The strip shows only groups with a live pin; the Settings lane keeps the
  // empty ones so they can be filled or removed.
  const pinGroups = useMemo(
    () => visibleGroups(groupRows(pins, bookmarks)),
    [pins, bookmarks],
  )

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

  // A tag write can take the row out of a filtered list; the panel follows it
  // rather than hovering over a row that is no longer there.
  useEffect(() => {
    if (!tagOpen) return
    if (!rows.some((row) => row.id === tagOpen.id)) setTagOpen(null)
  }, [rows, tagOpen])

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

  // Renaming happens in place: the row's name becomes a field and the rest of
  // the row keeps its metrics. The row is no longer a button while it is being
  // edited, because a button cannot contain one.
  const focusRow = (id) => {
    requestAnimationFrame(() => {
      document.querySelector(`.all-item[data-row-id="${id}"]`)?.focus()
    })
  }

  // Focus returns to the row only when the edit ended without the user moving
  // focus somewhere else: a Tab that lands on the next control keeps its
  // target, and a click into another field keeps its caret.
  const restoreFocus = (id) => {
    const active = document.activeElement
    if (active && active !== document.body) return
    focusRow(id)
  }

  const startRename = (row) => {
    cancelledRef.current = false
    setEditing({ id: row.id, draft: row.title })
  }

  const cancelRename = (row) => {
    cancelledRef.current = true
    setEditing(null)
    focusRow(row.id)
  }

  // Enter blurs the field rather than committing directly, so a click away and
  // a keypress take exactly the same path.
  const commitRename = async (row) => {
    if (cancelledRef.current) {
      cancelledRef.current = false
      return
    }

    const patch = renamePatch(row.title, editingRef.current?.draft ?? '')
    if (!patch) {
      setEditing(null)
      restoreFocus(row.id)
      return
    }

    setRowBusy(true)
    setRowError(null)
    try {
      await api.bookmarks.update(row.id, patch)
      // Another row's rename may have started while the write was in flight;
      // only the row this write belongs to closes.
      if (editingRef.current?.id === row.id) {
        setEditing(null)
        restoreFocus(row.id)
      }
      await onChanged()
    } catch (cause) {
      setRowError(String(cause?.message ?? cause))
      // The write failed, not the edit: keep the text where the user left it.
      // The field is disabled for the length of the write, so the focus comes
      // back on the frame after it is enabled again.
      if (editingRef.current?.id === row.id) {
        requestAnimationFrame(() => nameRef.current?.focus())
      }
    } finally {
      setRowBusy(false)
    }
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

  // The × on a chip is the fast path: one key comes off, and the rest of the
  // set — tags the board hides included — is carried through by planTags.
  const removeTag = async (row, key) => {
    setRowBusy(true)
    setRowError(null)
    try {
      const plan = planTags({ bookmarks, selectedIds: [row.id], removes: [key] })
      for (const step of plan) {
        await api.bookmarks.update(step.id, { tag_keys: step.tag_keys })
      }
      await onChanged()
    } catch (cause) {
      setRowError(String(cause?.message ?? cause))
    } finally {
      setRowBusy(false)
    }
  }

  const openTags = (row, anchor) => {
    setTagOpen((current) =>
      current?.id === row.id ? null : { id: row.id, name: row.name, anchor },
    )
  }

  const closeTags = useCallback(() => setTagOpen(null), [])

  return (
    <main className="all-page" aria-label="All links">
      {jump && (
        <JumpBar
          config={jump.config}
          mode={jump.mode}
          lastRepo={jump.lastRepo}
          recent={jump.recent}
          autoFocus={jumpAutoFocus}
          focusSignal={jumpFocus}
          onMode={onJumpMode}
          onJump={onJump}
          onManage={onManageRepos}
        />
      )}

      {pinGroups.length > 0 && (
        <PinsStrip
          groups={pinGroups}
          scroll={pinScroll}
          onScroll={onPinScroll}
          onOpen={onOpen}
          onManage={onManagePins}
        />
      )}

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
              const editingThis = editing?.id === row.id
              // The tag line is a control, so it sits below the row button
              // rather than inside it: a button cannot hold buttons of its own.
              const meta = (
                <div className="all-meta">
                  <span className="all-tags" title={tagTitle}>
                    {row.tags.length > 0 ? (
                      row.tags.map((tag) => (
                        <span className="all-tag" key={tag.key}>
                          <span className="all-tag-label">
                            <span className="all-tag-type">{tag.typeKey}</span>:{tag.label}
                          </span>
                          <button
                            type="button"
                            className="all-tag-x"
                            aria-label={`Remove ${tag.typeKey}:${tag.label} from ${row.name}`}
                            title={`Remove ${tag.typeKey}:${tag.label}`}
                            disabled={rowBusy}
                            onClick={() => void removeTag(row, tag.key)}
                          >
                            <Icon name="close" size={9} />
                          </button>
                        </span>
                      ))
                    ) : (
                      <span className="all-tag all-tag-untagged">untagged</span>
                    )}
                  </span>
                  <button
                    type="button"
                    className="all-tag-add"
                    aria-haspopup="dialog"
                    aria-expanded={tagOpen?.id === row.id}
                    aria-label={`Edit the tags for ${row.name}`}
                    title="Edit tags"
                    disabled={rowBusy}
                    onClick={(event) => openTags(row, event.currentTarget)}
                  >
                    <Icon name="plus" size={12} />
                  </button>
                  <span className="all-facts">
                    {visitLabel(row.openCount)} · added {row.addedLabel}
                  </span>
                </div>
              )

              return (
                <li key={row.id} className="all-row" data-editing={editingThis || undefined}>
                  {editingThis ? (
                    // A button cannot hold a field, so the row is a div for as
                    // long as the name is being edited. The rest keeps its place.
                    <div className="all-item all-item-editing">
                      <span className="all-top">
                        <Favicon className="all-mono" url={row.url} fallback={row.monogram} />
                        <input
                          ref={nameRef}
                          className="all-name-edit"
                          value={editing.draft}
                          placeholder={row.domain || row.url}
                          aria-label={`Name for ${row.name}`}
                          maxLength={TITLE_MAX}
                          spellCheck={false}
                          disabled={rowBusy}
                          onChange={(event) => setEditing({ id: row.id, draft: event.target.value })}
                          onBlur={() => void commitRename(row)}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter') {
                              event.preventDefault()
                              event.currentTarget.blur()
                            }
                            if (event.key === 'Escape') {
                              event.preventDefault()
                              event.stopPropagation()
                              cancelRename(row)
                            }
                          }}
                        />
                      </span>
                      <span className="all-url" title={row.url}>
                        {row.url}
                      </span>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="all-item"
                      data-row-id={row.id}
                      onClick={() => onOpen(row.id, row.url)}
                    >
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
                    </button>
                  )}

                  {meta}

                  {!editingThis && (
                    <RowMenu
                      row={row}
                      groups={pins?.groups ?? []}
                      pinnedGroupIds={pinnedGroupIds(pins, row.id)}
                      onTogglePin={(groupId) => onPinToggle?.(groupId, row.id)}
                      onManagePins={onManagePins}
                      onRename={(target) => startRename(target)}
                      onDelete={(target) => void removeLink(target)}
                    />
                  )}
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

      {tagOpen && (
        <TagPopover
          api={api}
          row={tagOpen}
          anchorEl={tagOpen.anchor}
          types={types}
          tags={tags}
          bookmarks={bookmarks}
          onClose={closeTags}
          onChanged={onChanged}
        />
      )}
    </main>
  )
}
