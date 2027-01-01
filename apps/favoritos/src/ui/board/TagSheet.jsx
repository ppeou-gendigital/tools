// The tag sheet: every tag, grouped by type, applied to the links selected on
// the board. A tag that some of the selection has reads as mixed; pressing it
// completes the set rather than clearing it, which is what "apply to all" means
// when you are looking at a batch.
//
// The footer is the same composer the board's lanes use: pick a type, type a
// label, press +. Creating a type swaps it for the one-field version. A filter
// appears once there are enough tags that scrolling becomes the work.

import { useEffect, useMemo, useRef, useState } from 'react'
import { coerceLabel, coerceTypeKey, isValidLabel, isValidTypeKey } from '../../api/core/slug.js'
import { planTags, tagChoices } from './picker.js'
import { Icon } from './icons.jsx'
import { TypeMark } from './TypeMark.jsx'

const linkWord = (count) => `${count} ${count === 1 ? 'link' : 'links'}`

const tagTitle = (row) =>
  row.state === 'all'
    ? `Remove ${row.key} from every selected link`
    : `Add ${row.key} to every selected link`

function TagChip({ row, total, busy, onToggle }) {
  return (
    <button
      type="button"
      className="tag-chip"
      data-state={row.state}
      role="checkbox"
      aria-checked={row.state === 'none' ? false : row.state === 'all' ? true : 'mixed'}
      disabled={busy}
      title={tagTitle(row)}
      onClick={() => onToggle(row)}
    >
      <span className="chip-mark" aria-hidden="true">
        {row.state === 'all' ? <Icon name="check" size={11} /> : row.state === 'some' ? '–' : ''}
      </span>
      <span className="chip-label">{row.label.replace(/-/g, ' ')}</span>
      {row.state === 'some' && (
        <span className="chip-count">
          {row.owned}/{total}
        </span>
      )}
    </button>
  )
}

export function TagSheet({ api, types = [], tags = [], bookmarks = [], selectedIds = [], onClose, onChanged }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [notice, setNotice] = useState(null)
  const [filter, setFilter] = useState('')
  const [chosenType, setChosenType] = useState('')
  const [label, setLabel] = useState('')
  const [addType, setAddType] = useState(false)
  const [typeDraft, setTypeDraft] = useState('')
  const sheetRef = useRef(null)

  const liveTypes = useMemo(
    () =>
      types
        .filter((type) => !type.deleted_at)
        .sort((a, b) => a.sort_order - b.sort_order || a.key.localeCompare(b.key)),
    [types],
  )

  const groups = useMemo(
    () => tagChoices({ types, tags, bookmarks, selectedIds }),
    [types, tags, bookmarks, selectedIds],
  )

  const typeKey = liveTypes.some((type) => type.key === chosenType)
    ? chosenType
    : (liveTypes[0]?.key ?? '')

  const labelSlug = coerceLabel(label)
  const canCreateTag = Boolean(typeKey) && isValidLabel(labelSlug)
  const typeKeyDraft = coerceTypeKey(typeDraft)
  const canCreateType = isValidTypeKey(typeKeyDraft)

  // Focus once: the page re-renders after every tag write, and a focus call on
  // each render would pull the caret back out of the "new tag" field.
  useEffect(() => {
    sheetRef.current?.focus()
  }, [])

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.stopPropagation()
        onClose()
      }
    }
    document.addEventListener('keydown', onKeyDown, true)
    return () => document.removeEventListener('keydown', onKeyDown, true)
  }, [onClose])

  const run = async (action) => {
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      await action()
      await onChanged()
    } catch (cause) {
      setError(String(cause?.message ?? cause))
    } finally {
      setBusy(false)
    }
  }

  const write = async (adds, removes) => {
    const plan = planTags({ bookmarks, selectedIds, adds, removes })
    for (const step of plan) {
      await api.bookmarks.update(step.id, { tag_keys: step.tag_keys })
    }
    return plan.length
  }

  const toggle = (row) =>
    void run(async () => {
      const count =
        row.state === 'all'
          ? await write([], [row.key])
          : await write([row.key], [])
      setNotice(
        `${row.key} ${row.state === 'all' ? 'removed from' : 'added to'} ${linkWord(
          count,
        )}.`,
      )
    })

  const createTag = (event) => {
    event.preventDefault()
    if (!canCreateTag) return
    void run(async () => {
      const { tag } = await api.tags.create({ type_key: typeKey, label: labelSlug })
      const key = `${tag.type_key}:${tag.label}`
      const count = await write([key], [])
      setLabel('')
      setNotice(`${key} added to ${linkWord(count)}.`)
    })
  }

  const createType = (event) => {
    event.preventDefault()
    if (!canCreateType) return
    void run(async () => {
      const { created } = await api.types.create({
        key: typeKeyDraft,
        name: typeDraft.trim() || typeKeyDraft,
        sort_order: (liveTypes.length + 1) * 10,
      })
      setTypeDraft('')
      setAddType(false)
      setChosenType(typeKeyDraft)
      setNotice(
        created ? `Added the ${typeKeyDraft} type.` : `The ${typeKeyDraft} type already exists.`,
      )
    })
  }

  const total = selectedIds.length
  const needle = filter.trim().toLowerCase()
  const visibleGroups = useMemo(() => {
    if (!needle) return groups
    return groups
      .map((group) => ({
        ...group,
        tags: group.tags.filter(
          (row) => row.label.toLowerCase().includes(needle) || group.name.toLowerCase().includes(needle),
        ),
      }))
      .filter((group) => group.tags.length > 0)
  }, [groups, needle])

  const tagCount = groups.reduce((sum, group) => sum + group.tags.length, 0)

  return (
    <div className="sheet-veil" onMouseDown={onClose}>
      <div
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sheet-title"
        tabIndex={-1}
        ref={sheetRef}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="sheet-head">
          <div>
            <h2 className="sheet-title" id="sheet-title">
              Tag {linkWord(total)}
            </h2>
            <p className="sheet-sub">
              {total === 1
                ? 'Press a tag to put it on this link; press a checked one to take it off.'
                : 'A tag lands on every selected link. A checked tag pressed again leaves them all.'}
            </p>
          </div>
          <button
            type="button"
            className="icon-btn"
            aria-label="Close the tag sheet"
            title="Close"
            onClick={onClose}
          >
            <Icon name="close" />
          </button>
        </header>

        <div className="sheet-body">
          {error && (
            <p className="sheet-error" role="alert">
              {error}
            </p>
          )}
          {notice && (
            <p className="sheet-notice" role="status">
              {notice}
            </p>
          )}

          {tagCount > 8 && (
            <input
              type="search"
              className="sheet-filter"
              placeholder={`Filter ${tagCount} tags`}
              value={filter}
              spellCheck={false}
              aria-label="Filter tags"
              onChange={(event) => setFilter(event.target.value)}
            />
          )}

          {visibleGroups.length > 0 ? (
            visibleGroups.map((group) => (
              <section className="chip-group" key={group.key} aria-label={group.name}>
                <h3 className="chip-group-name">
                  {group.icon && (
                    <span className="chip-group-icon" aria-hidden="true">
                      <TypeMark name={group.icon} size={13} />
                    </span>
                  )}
                  <span>{group.name}</span>
                  <span className="chip-group-count">{group.tags.length}</span>
                </h3>
                <div className="chip-row">
                  {group.tags.map((row) => (
                    <TagChip key={row.key} row={row} total={total} busy={busy} onToggle={toggle} />
                  ))}
                </div>
              </section>
            ))
          ) : (
            <p className="sheet-empty">
              {groups.length === 0
                ? liveTypes.length === 0
                  ? 'No types yet. A tag lives inside a type — make the first one below.'
                  : 'No tags yet in these types. Make the first one below.'
                : `No tags match “${filter.trim()}”.`}
            </p>
          )}
        </div>

        <footer className="sheet-foot">
          {addType || liveTypes.length === 0 ? (
            <form className="composer sheet-composer" onSubmit={createType}>
              <div className="composer-row">
                <input
                  className="composer-field"
                  placeholder="New type"
                  value={typeDraft}
                  spellCheck={false}
                  aria-label="New type name"
                  onChange={(event) => setTypeDraft(event.target.value)}
                />
                <button
                  type="submit"
                  className="composer-add"
                  disabled={!canCreateType || busy}
                  aria-label="Add type"
                  title="Add type"
                >
                  <Icon name="plus" size={15} />
                </button>
              </div>
              <div className="sheet-composer-foot">
                <p className="composer-note">
                  {typeDraft.trim()
                    ? canCreateType
                      ? `key: ${typeKeyDraft}`
                      : '2–24 letters, digits or dashes'
                    : 'The key is fixed once created'}
                </p>
                {liveTypes.length > 0 && (
                  <button type="button" className="row-action" onClick={() => setAddType(false)}>
                    Cancel
                  </button>
                )}
              </div>
            </form>
          ) : (
            <form className="composer sheet-composer" onSubmit={createTag}>
              <div className="composer-row">
                <span className="select-wrap">
                  <select
                    className="composer-select"
                    value={typeKey}
                    aria-label="Tag type"
                    onChange={(event) => setChosenType(event.target.value)}
                  >
                    {liveTypes.map((type) => (
                      <option key={type.key} value={type.key}>
                        {type.name}
                      </option>
                    ))}
                  </select>
                </span>
                <input
                  className="composer-field"
                  placeholder="New tag"
                  value={label}
                  spellCheck={false}
                  aria-label="New tag label"
                  onChange={(event) => setLabel(event.target.value)}
                />
                <button
                  type="submit"
                  className="composer-add"
                  disabled={!canCreateTag || busy}
                  aria-label="Add and apply tag"
                  title="Add and apply"
                >
                  <Icon name="plus" size={15} />
                </button>
              </div>
              <div className="sheet-composer-foot">
                <p className="composer-note" aria-live="polite">
                  {!label.trim()
                    ? `New tag in ${liveTypes.find((type) => type.key === typeKey)?.name ?? typeKey}`
                    : canCreateTag
                      ? `${typeKey}:${labelSlug} · applied to ${linkWord(total)}`
                      : 'letters, digits or dashes'}
                </p>
                <button type="button" className="row-action" onClick={() => setAddType(true)}>
                  New type
                </button>
              </div>
            </form>
          )}
        </footer>
      </div>
    </div>
  )
}
