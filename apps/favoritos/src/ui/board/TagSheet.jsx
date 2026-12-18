// The tag sheet: every tag, grouped by type, applied to the links selected on
// the board. A tag that some of the selection has reads as mixed; pressing it
// completes the set rather than clearing it, which is what "apply to all" means
// when you are looking at a batch.
//
// Creating a tag lives here too, and so does creating the first type, because a
// fresh store has neither and the Inbox could never be emptied otherwise.

import { useEffect, useMemo, useRef, useState } from 'react'
import { coerceLabel, coerceTypeKey, isValidLabel, isValidTypeKey } from '../../api/core/slug.js'
import { planTags, tagChoices } from './picker.js'
import { Icon } from './icons.jsx'

const linkWord = (count) => `${count} ${count === 1 ? 'link' : 'links'}`

const tagTitle = (row) =>
  row.state === 'all'
    ? `Remove ${row.key} from every selected link`
    : `Add ${row.key} to every selected link`

function TagChip({ row, busy, onToggle }) {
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
    </button>
  )
}

export function TagSheet({ api, types = [], tags = [], bookmarks = [], selectedIds = [], onClose, onChanged }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [notice, setNotice] = useState(null)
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
              A tag lands on every selected link. A checked tag pressed again leaves them all.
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
          {notice && <p className="sheet-notice">{notice}</p>}

          {groups.length > 0 ? (
            groups.map((group) => (
              <section className="chip-group" key={group.key} aria-label={group.name}>
                <h3 className="chip-group-name">{group.name}</h3>
                <div className="chip-row">
                  {group.tags.map((row) => (
                    <TagChip key={row.key} row={row} busy={busy} onToggle={toggle} />
                  ))}
                </div>
              </section>
            ))
          ) : (
            <p className="sheet-empty">
              {liveTypes.length === 0
                ? 'No types yet. A tag lives inside a type — make the first one below.'
                : 'No tags yet in these types. Make the first one below.'}
            </p>
          )}
        </div>

        <footer className="sheet-foot">
          {addType || liveTypes.length === 0 ? (
            <form className="sheet-new" onSubmit={createType}>
              <label className="sheet-field">
                <span className="sheet-label">New type</span>
                <input
                  className="text-input"
                  placeholder="e.g. Reading"
                  value={typeDraft}
                  spellCheck={false}
                  onChange={(event) => setTypeDraft(event.target.value)}
                />
              </label>
              <code className="slug-preview">
                {typeDraft.trim() ? (canCreateType ? `key: ${typeKeyDraft}` : '2–24 letters, digits or dashes') : ''}
              </code>
              <button type="submit" className="btn" disabled={!canCreateType || busy}>
                Add type
              </button>
              {liveTypes.length > 0 && (
                <button type="button" className="row-action" onClick={() => setAddType(false)}>
                  Cancel
                </button>
              )}
            </form>
          ) : (
            <form className="sheet-new" onSubmit={createTag}>
              <label className="sheet-field">
                <span className="sheet-label">New tag</span>
                <select
                  className="text-input type-select"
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
              </label>
              <label className="sheet-field sheet-field-grow">
                <span className="sheet-label">Label</span>
                <input
                  className="text-input"
                  placeholder="e.g. CSS"
                  value={label}
                  spellCheck={false}
                  onChange={(event) => setLabel(event.target.value)}
                />
              </label>
              <code className="slug-preview">
                {label.trim() ? (canCreateTag ? `${typeKey}:${labelSlug}` : 'letters, digits or dashes') : ''}
              </code>
              <button type="submit" className="btn" disabled={!canCreateTag || busy}>
                Add &amp; apply
              </button>
              <button type="button" className="row-action" onClick={() => setAddType(true)}>
                New type
              </button>
            </form>
          )}
        </footer>
      </div>
    </div>
  )
}
