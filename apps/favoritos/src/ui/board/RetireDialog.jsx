// Deleting a tag or a type for good, with the question the API cannot answer:
// what happens to the links that carry it. One dialog for both, because the
// choices are the same shape — keep the links, delete them, or (for a tag)
// move them somewhere else.
//
// The counts come from `api.retire.usage` rather than from the rows, so a type
// whose two tags share a link says "2 links", not 3.

import { useEffect, useMemo, useRef, useState } from 'react'
import { Icon } from './icons.jsx'

const linkWord = (count) => `${count} ${count === 1 ? 'link' : 'links'}`
const tagWord = (count) => `${count} ${count === 1 ? 'tag' : 'tags'}`

function Option({ value, policy, title, note, danger, onChoose, children }) {
  const checked = policy === value
  return (
    <label className="retire-option" data-checked={checked || undefined} data-danger={danger || undefined}>
      <input
        type="radio"
        name="retire-policy"
        value={value}
        checked={checked}
        onChange={() => onChoose(value)}
      />
      <span className="retire-option-text">
        <span className="retire-option-title">{title}</span>
        <span className="retire-option-note">{note}</span>
        {children}
      </span>
    </label>
  )
}

export function RetireDialog({ api, target, tags = [], onClose, onDone }) {
  const kind = target.kind
  const tag = kind === 'tag' ? target.tag : null
  const type = kind === 'type' ? target.type : null
  const ref = kind === 'tag' ? tag.id : type.key

  const [usage, setUsage] = useState(null)
  const [policy, setPolicy] = useState('detach')
  const [moveTo, setMoveTo] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const sheetRef = useRef(null)

  const moveGroups = useMemo(() => {
    if (kind !== 'tag') return []
    const groups = []
    for (const row of tags) {
      if (row.id === tag.id) continue
      const last = groups[groups.length - 1]
      if (last && last.key === row.typeKey) last.rows.push(row)
      else groups.push({ key: row.typeKey, name: row.typeName, rows: [row] })
    }
    return groups
  }, [kind, tag, tags])

  const firstTarget = moveGroups[0]?.rows[0]?.id ?? ''

  useEffect(() => {
    sheetRef.current?.focus()
  }, [])

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      onClose()
    }
    document.addEventListener('keydown', onKeyDown, true)
    return () => document.removeEventListener('keydown', onKeyDown, true)
  }, [onClose])

  useEffect(() => {
    let alive = true
    setUsage(null)
    api.retire
      .usage({ kind, ref })
      .then((found) => {
        if (alive) setUsage(found)
      })
      .catch((cause) => {
        if (alive) setError(String(cause?.message ?? cause))
      })
    return () => {
      alive = false
    }
  }, [api, kind, ref])

  const links = usage?.links ?? 0
  const tagCount = usage?.tags ?? 0
  const isEmpty = usage != null && links === 0
  const noTargets = kind === 'tag' && moveGroups.length === 0

  const title =
    kind === 'tag' ? `Delete the ${tag.key} tag` : `Delete the ${type.name} type`
  const summary =
    kind === 'tag'
      ? usage == null
        ? 'Counting its links…'
        : isEmpty
          ? 'No link carries this tag, so nothing else changes.'
          : `It is on ${linkWord(links)}. What should happen to them?`
      : usage == null
        ? 'Counting its tags and links…'
        : `${tagWord(tagCount)} ${tagCount === 1 ? 'lives' : 'live'} inside it${tagCount ? `, and ${linkWord(links)} carry them` : ''}.`

  const confirmLabel =
    kind === 'tag'
      ? policy === 'move'
        ? 'Move and delete tag'
        : policy === 'delete'
          ? `Delete tag and ${linkWord(links)}`
          : 'Delete tag'
      : policy === 'delete'
        ? `Delete type and ${linkWord(links)}`
        : 'Delete type'

  const confirm = async () => {
    setBusy(true)
    setError(null)
    try {
      let message
      if (kind === 'tag') {
        if (isEmpty) {
          await api.retire.removeTag(tag.id, { links: 'detach' })
          message = `Deleted the ${tag.key} tag.`
        } else if (policy === 'move') {
          const result = await api.migration.merge(tag.id, moveTo || firstTarget, { source: 'delete' })
          message = `Moved ${linkWord(result.counts.bookmarks)} to ${result.to} and deleted ${tag.key}.`
        } else {
          const result = await api.retire.removeTag(tag.id, { links: policy })
          message =
            policy === 'delete'
              ? `Deleted ${tag.key} and ${linkWord(result.links)}.`
              : `Deleted ${tag.key}; ${linkWord(result.links)} kept.`
        }
      } else if (isEmpty) {
        const result = await api.retire.removeType(type.key, { links: 'detach' })
        message = `Deleted the ${type.key} type${result.tags ? ` and ${tagWord(result.tags)}` : ''}.`
      } else {
        const result = await api.retire.removeType(type.key, { links: policy })
        message =
          policy === 'delete'
            ? `Deleted ${type.key}, ${tagWord(result.tags)} and ${linkWord(result.links)}.`
            : `Deleted ${type.key} and ${tagWord(result.tags)}; ${linkWord(result.links)} kept.`
      }
      await onDone(message)
    } catch (cause) {
      setError(String(cause?.message ?? cause))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="sheet-veil" onMouseDown={onClose}>
      <div
        className="sheet retire-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="retire-title"
        tabIndex={-1}
        ref={sheetRef}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="sheet-head">
          <div>
            <h2 className="sheet-title" id="retire-title">
              {title}
            </h2>
            <p className="sheet-sub">{summary}</p>
          </div>
          <button
            type="button"
            className="icon-btn"
            aria-label="Close"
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

          {!isEmpty && usage != null && (
            <div className="retire-options">
              <Option
                value="detach"
                policy={policy}
                onChoose={setPolicy}
                title={
                  kind === 'tag'
                    ? `Remove it from ${linkWord(links)}`
                    : `Remove its ${tagWord(tagCount)} from ${linkWord(links)}`
                }
                note={
                  kind === 'tag'
                    ? 'The links stay; only the tag goes.'
                    : 'The links stay; the type and its tags go.'
                }
              />

              {kind === 'tag' && (
                <Option
                  value="move"
                  policy={policy}
                  onChoose={setPolicy}
                  title="Move its links to another tag"
                  note={
                    noTargets
                      ? 'There is no other tag to move them to yet.'
                      : 'The tag goes; the links keep the target tag instead.'
                  }
                >
                  {policy === 'move' && noTargets && (
                    <span className="retire-option-note">Create another tag first.</span>
                  )}
                  {policy === 'move' && !noTargets && (
                    <select
                      className="text-input retire-select"
                      value={moveTo || firstTarget}
                      aria-label="Move the links to"
                      onChange={(event) => setMoveTo(event.target.value)}
                    >
                      {moveGroups.map((group) => (
                        <optgroup key={group.key} label={group.name}>
                          {group.rows.map((row) => (
                            <option key={row.id} value={row.id}>
                              {row.key}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                  )}
                </Option>
              )}

              <Option
                value="delete"
                policy={policy}
                onChoose={setPolicy}
                danger
                title={
                  kind === 'tag'
                    ? `Delete the ${linkWord(links)} that carry it`
                    : `Delete the ${linkWord(links)} that carry them`
                }
                note="Those links go too, even when other tags hold them."
              />
            </div>
          )}

          {usage == null && !error && <p className="sheet-empty">Reading the database…</p>}
        </div>

        <footer className="sheet-foot">
          <button
            type="button"
            className="btn"
            data-danger=""
            onClick={confirm}
            disabled={busy || usage == null || (policy === 'move' && noTargets)}
          >
            {busy ? 'Deleting…' : confirmLabel}
          </button>
          <button type="button" className="row-action" onClick={onClose}>
            Cancel
          </button>
        </footer>
      </div>
    </div>
  )
}
