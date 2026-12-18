// Settings: the two things a tile cannot change — the types that namespace tag
// keys, and the tags themselves. A type's key is fixed at creation; its name
// and its place in the lane order are editable. Tags are archived rather than
// deleted here, because archiving keeps the links a tag holds.
//
// Every write goes through the API and then asks the page to re-read the
// document, so this view never keeps a private copy of the store.

import { useEffect, useRef, useState } from 'react'
import { coerceTypeKey, isValidTypeKey } from '../../api/core/slug.js'
import { Icon } from './icons.jsx'

const tagWord = (count) => `${count} ${count === 1 ? 'tag' : 'tags'}`
const linkWord = (count) => `${count} ${count === 1 ? 'link' : 'links'}`

function TypeRow({ type, index, last, armed, busy, name, onName, onCommit, onMove, onDelete }) {
  // Escape must not commit: the field is blurred after the draft is reset, and
  // a blur that followed a cancel would otherwise save the cancelled text.
  const cancelled = useRef(false)

  return (
    <li className="type-row">
      <div className="order-pair">
        <button
          type="button"
          className="mini-btn"
          disabled={busy || index === 0}
          aria-label={`Move ${type.name} up`}
          title="Move up"
          onClick={() => onMove(-1)}
        >
          <Icon name="up" size={13} />
        </button>
        <button
          type="button"
          className="mini-btn"
          disabled={busy || last}
          aria-label={`Move ${type.name} down`}
          title="Move down"
          onClick={() => onMove(1)}
        >
          <Icon name="down" size={13} />
        </button>
      </div>

      <code className="row-key">{type.key}</code>

      <input
        className="text-input type-name"
        value={name}
        aria-label={`Name for the ${type.key} type`}
        spellCheck={false}
        onChange={(event) => onName(event.target.value)}
        onBlur={() => {
          if (cancelled.current) {
            cancelled.current = false
            return
          }
          onCommit()
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') event.currentTarget.blur()
          if (event.key === 'Escape') {
            // Put the old name back and leave the field; the view stays open.
            event.stopPropagation()
            cancelled.current = true
            onName(type.name)
            event.currentTarget.blur()
          }
        }}
      />

      <span className="row-count">{tagWord(type.tagCount)}</span>

      <button
        type="button"
        className="row-action"
        data-armed={armed || undefined}
        disabled={busy || type.tagCount > 0}
        title={
          type.tagCount > 0
            ? `Still has ${tagWord(type.tagCount)}; move or delete them first`
            : `Delete the ${type.key} type`
        }
        onClick={onDelete}
      >
        {armed ? 'Confirm' : 'Delete'}
      </button>
    </li>
  )
}

function TagRow({ tag, busy, onArchive, onRestore }) {
  const restore = Boolean(onRestore)
  return (
    <li className="tag-row">
      <code className="row-key">{tag.key}</code>
      <span className="row-count">{linkWord(tag.linkCount)}</span>
      {!restore && tag.typeName ? <span className="row-type">{tag.typeName}</span> : null}
      <button
        type="button"
        className="row-action"
        disabled={busy}
        onClick={restore ? () => onRestore(tag) : () => onArchive(tag)}
      >
        {restore ? 'Restore' : 'Archive'}
      </button>
    </li>
  )
}

export function Settings({ api, status, types, tags, archived, onBack, onChanged }) {
  const [names, setNames] = useState({})
  const [draft, setDraft] = useState('')
  const [armed, setArmed] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [notice, setNotice] = useState(null)

  // Escape backs out of a delete confirmation first, then out of Settings.
  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key !== 'Escape') return
      if (armed) {
        setArmed(null)
        return
      }
      onBack()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [armed, onBack])

  const run = async (action) => {
    setBusy(true)
    setError(null)
    setNotice(null)
    setArmed(null)
    try {
      await action()
      await onChanged()
    } catch (cause) {
      setError(String(cause?.message ?? cause))
    } finally {
      setBusy(false)
    }
  }

  const rename = (type) => {
    const value = (names[type.key] ?? type.name).trim()
    if (!value || value === type.name) {
      setNames((all) => ({ ...all, [type.key]: type.name }))
      return
    }
    void run(async () => {
      await api.types.update(type.key, { name: value })
      setNames((all) => {
        const next = { ...all }
        delete next[type.key]
        return next
      })
    })
  }

  const move = (key, delta) => {
    const order = types.map((type) => type.key)
    const from = order.indexOf(key)
    const to = from + delta
    if (from < 0 || to < 0 || to >= order.length) return
    order.splice(to, 0, order.splice(from, 1)[0])

    void run(async () => {
      for (const [index, typeKey] of order.entries()) {
        const type = types.find((row) => row.key === typeKey)
        const sort_order = (index + 1) * 10
        if (type && type.sortOrder !== sort_order) {
          await api.types.update(typeKey, { sort_order })
        }
      }
    })
  }

  const remove = (type) => {
    if (armed !== type.key) {
      setArmed(type.key)
      return
    }
    void run(() => api.types.delete(type.key))
  }

  const createType = (event) => {
    event.preventDefault()
    const key = coerceTypeKey(draft)
    if (!isValidTypeKey(key)) return
    void run(async () => {
      const { created } = await api.types.create({
        key,
        name: draft.trim() || key,
        sort_order: (types.length + 1) * 10,
      })
      setDraft('')
      setNotice(created ? `Added the ${key} type.` : `The ${key} type already exists.`)
    })
  }

  const draftKey = coerceTypeKey(draft)
  const canCreate = isValidTypeKey(draftKey)

  return (
    <div className="page">
      <header className="page-head settings-head">
        <button
          type="button"
          className="icon-btn"
          aria-label="Back to the board"
          title="Back to the board"
          onClick={onBack}
        >
          <Icon name="back" />
        </button>
        <div className="titles">
          <h1 className="title">Settings</h1>
          <p className="subtitle">
            {types.length} {types.length === 1 ? 'type' : 'types'} ·{' '}
            {tags.length + archived.length} {tags.length + archived.length === 1 ? 'tag' : 'tags'}
          </p>
        </div>
      </header>

      <main className="settings-body">
        {status === 'loading' && <p className="settings-hint">Reading your tags…</p>}
        {status === 'error' && (
          <p className="settings-error" role="alert">
            The database could not be read, so these lists are empty rather than true.
          </p>
        )}
        {error && (
          <p className="settings-error" role="alert">
            {error}
          </p>
        )}
        {notice && <p className="settings-notice">{notice}</p>}

        <section className="settings-section" aria-labelledby="settings-types">
          <div className="section-head">
            <h2 id="settings-types">Types</h2>
            <p>
              A type is the namespace of a tag key (<code>work:jira</code>). The key never
              changes; the name and the order do.
            </p>
          </div>

          {types.length > 0 ? (
            <ul className="type-list">
              {types.map((type, index) => (
                <TypeRow
                  key={type.key}
                  type={type}
                  index={index}
                  last={index === types.length - 1}
                  armed={armed === type.key}
                  busy={busy}
                  name={names[type.key] ?? type.name}
                  onName={(value) => setNames((all) => ({ ...all, [type.key]: value }))}
                  onCommit={() => rename(type)}
                  onMove={(delta) => move(type.key, delta)}
                  onDelete={() => remove(type)}
                />
              ))}
            </ul>
          ) : (
            <p className="settings-hint">No types yet. Add one below — a tag needs a type to live in.</p>
          )}

          <form className="new-type" onSubmit={createType}>
            <label className="new-type-label" htmlFor="new-type-name">
              New type
            </label>
            <input
              id="new-type-name"
              className="text-input"
              placeholder="e.g. Research"
              value={draft}
              spellCheck={false}
              onChange={(event) => {
                setDraft(event.target.value)
                setNotice(null)
              }}
            />
            <code className="slug-preview" aria-live="polite">
              {draft.trim() ? (canCreate ? `key: ${draftKey}` : '2–24 letters, digits or dashes') : ''}
            </code>
            <button type="submit" className="btn" disabled={!canCreate || busy}>
              Add type
            </button>
          </form>
        </section>

        <section className="settings-section" aria-labelledby="settings-tags">
          <div className="section-head">
            <h2 id="settings-tags">Tags</h2>
            <p>A tag is one label inside a type. Archiving hides it from the board and keeps its links.</p>
          </div>

          {tags.length > 0 ? (
            <ul className="tag-list">
              {tags.map((tag) => (
                <TagRow key={tag.id} tag={tag} busy={busy} onArchive={(row) => void run(() => api.tags.archive(row.id))} />
              ))}
            </ul>
          ) : (
            <p className="settings-hint">No tags yet. They arrive with the picker on a link.</p>
          )}
        </section>

        <section className="settings-section" aria-labelledby="settings-archived">
          <div className="section-head">
            <h2 id="settings-archived">Archived tags</h2>
            <p>Restoring puts the tag back on the board; its links never left.</p>
          </div>

          {archived.length > 0 ? (
            <ul className="tag-list">
              {archived.map((tag) => (
                <TagRow
                  key={tag.id}
                  tag={tag}
                  busy={busy}
                  onRestore={(row) => void run(() => api.tags.unarchive(row.id))}
                />
              ))}
            </ul>
          ) : (
            <p className="settings-hint">Nothing archived.</p>
          )}
        </section>
      </main>
    </div>
  )
}
