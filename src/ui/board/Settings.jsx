// Settings: the two things a tile cannot change — the types that namespace tag
// keys, and the tags themselves. A type's key is fixed at creation; its name
// and its place in the lane order are editable. Tags are archived rather than
// deleted here, because archiving keeps the links a tag holds.
//
// The page is three lanes: tags, types and the archived tags. Each lane is a
// column with a one-line composer at the top and its rows below; a lane holds
// a form, not a pack of tiles, so this reuses the board's lane chrome and none
// of its engine.
//
// A row reads as a line of text with quiet controls, not as a form: the name
// is a borderless field that only shows its box on hover or focus, keys are
// small mono text, and the destructive actions are icons so the list does not
// repeat "Delete" eighty times.
//
// Every write goes through the API and then asks the page to re-read the
// document, so this view never keeps a private copy of the store.

import { useEffect, useMemo, useRef, useState } from 'react'
import {
  coerceLabel,
  coerceTypeKey,
  isValidLabel,
  isValidTypeKey,
} from '../../api/core/slug.js'
import { fadeState } from './engine.js'
import { Icon } from './icons.jsx'
import { RetireDialog } from './RetireDialog.jsx'
import { TYPE_ICONS } from './typeIcons.js'
import { CatalogSvg, TypeMark } from './TypeMark.jsx'
import { filterCatalog, loadIconCatalog } from './iconCatalog.js'

const tagWord = (count) => `${count} ${count === 1 ? 'tag' : 'tags'}`
const linkWord = (count) => `${count} ${count === 1 ? 'link' : 'links'}`

function MoveButton({ direction, label, disabled, onClick }) {
  return (
    <button
      type="button"
      className={`mini-btn move-${direction}`}
      disabled={disabled}
      aria-label={label}
      title={direction === 'up' ? 'Move up' : 'Move down'}
      onClick={onClick}
    >
      <Icon name={direction} size={13} />
    </button>
  )
}

function LaneHead({ id, name, count, hint }) {
  return (
    <div className="settings-lane-head">
      <h2 className="settings-lane-name" id={id}>
        <span>{name}</span>
        {count != null && <span className="settings-lane-count">{count}</span>}
      </h2>
      <p className="settings-lane-desc">{hint}</p>
    </div>
  )
}

function TypeIconPicker({ type, busy, onPick }) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [catalog, setCatalog] = useState(null)
  const [loading, setLoading] = useState(false)
  const [loadError, setLoadError] = useState('')
  const wrapperRef = useRef(null)

  useEffect(() => {
    if (!open) return undefined
    const onPointerDown = (event) => {
      if (!wrapperRef.current?.contains(event.target)) setOpen(false)
    }
    const onKeyDown = (event) => {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  // The full set arrives on the first search, not on open: the curated list is
  // enough until someone asks for something outside it. The request is tracked
  // by a ref, not by the loading flag (which would re-run this effect and
  // cancel its own result).
  const needle = query.trim().toLowerCase()
  const requested = useRef(false)
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  useEffect(() => {
    if (!needle || catalog || requested.current) return
    requested.current = true
    setLoading(true)
    setLoadError('')
    loadIconCatalog()
      .then((data) => {
        if (mounted.current) setCatalog(data)
      })
      .catch(() => {
        if (mounted.current) {
          setLoadError('The icon catalog could not be read.')
          requested.current = false
        }
      })
      .finally(() => {
        if (mounted.current) setLoading(false)
      })
  }, [catalog, needle])

  const current = type.icon || 'tag'
  const curated = needle
    ? TYPE_ICONS.filter((entry) => entry.name.includes(needle))
    : TYPE_ICONS
  const results = catalog && needle ? filterCatalog(catalog, query) : null

  const pick = (name) => {
    setOpen(false)
    setQuery('')
    onPick(name)
  }

  return (
    <div className="type-icon" ref={wrapperRef}>
      <button
        type="button"
        className="type-icon-btn"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`Icon for the ${type.key} type`}
        title="Choose an icon"
        disabled={busy}
        onClick={() => {
          setOpen((value) => !value)
          setQuery('')
        }}
      >
        <TypeMark name={current} size={15} />
      </button>

      {open && (
        <div className="icon-pick" role="dialog" aria-label="Choose an icon">
          <input
            type="search"
            className="icon-search"
            placeholder="Search all 5,600 icons"
            value={query}
            spellCheck={false}
            aria-label="Search icons"
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                event.stopPropagation()
                setOpen(false)
                return
              }
              if (event.key !== 'Enter') return
              const first = results?.shown[0] ?? curated[0]?.name
              if (!first) return
              event.preventDefault()
              pick(first)
            }}
          />

          {results ? (
            <div className="icon-grid" role="group" aria-label="Icons">
              {results.shown.map((name) => (
                <button
                  key={name}
                  type="button"
                  className="icon-cell"
                  data-checked={name === current || undefined}
                  aria-label={name}
                  title={name}
                  onClick={() => pick(name)}
                >
                  <CatalogSvg markup={catalog[name].svg} size={16} />
                </button>
              ))}
              {results.shown.length === 0 && (
                <span className="icon-empty">No icons match that search.</span>
              )}
            </div>
          ) : loading ? (
            <p className="icon-empty">Loading the icon catalog…</p>
          ) : (
            <div className="icon-grid" role="group" aria-label="Icons">
              {curated.map((entry) => (
                <button
                  key={entry.name}
                  type="button"
                  className="icon-cell"
                  data-checked={entry.name === current || undefined}
                  aria-label={entry.name}
                  title={entry.name}
                  onClick={() => pick(entry.name)}
                >
                  <entry.Icon size={16} stroke={1.7} />
                </button>
              ))}
              {curated.length === 0 && (
                <span className="icon-empty">No icons match that search.</span>
              )}
            </div>
          )}

          {loadError && <p className="icon-error">{loadError}</p>}
          {results && (
            <p className="icon-count" aria-live="polite">
              {results.total.toLocaleString()} icons
              {results.total > results.shown.length
                ? ` · showing ${results.shown.length}, keep typing`
                : ''}
            </p>
          )}
        </div>
      )}
    </div>
  )
}

function TypeRow({ type, index, last, busy, name, onName, onCommit, onMove, onDelete, onIcon }) {
  // Escape must not commit: the field is blurred after the draft is reset, and
  // a blur that followed a cancel would otherwise save the cancelled text.
  const cancelled = useRef(false)

  return (
    <li className="type-row">
      <span className="row-moves">
        <MoveButton
          direction="up"
          label={`Move ${type.name} up`}
          disabled={busy || index === 0}
          onClick={() => onMove(-1)}
        />
        <MoveButton
          direction="down"
          label={`Move ${type.name} down`}
          disabled={busy || last}
          onClick={() => onMove(1)}
        />
      </span>

      <span className="row-main">
        <TypeIconPicker type={type} busy={busy} onPick={onIcon} />
        <input
          className="type-name"
          name={type.key}
          value={name}
          title={`key: ${type.key}`}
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

        <code className="row-key" title={`key: ${type.key}`}>
          {type.key}
        </code>

        <span className="row-count">{tagWord(type.tagCount)}</span>
      </span>

      <button
        type="button"
        className="icon-action"
        data-danger=""
        disabled={busy}
        aria-label={`Delete the ${type.key} type`}
        title={`Delete the ${type.key} type…`}
        onClick={onDelete}
      >
        <Icon name="trash" size={15} />
      </button>
    </li>
  )
}

function TagRow({ tag, first, last, busy, onMove, onArchive, onDelete }) {
  return (
    <li className="tag-row">
      <span className="row-moves">
        <MoveButton
          direction="up"
          label={`Move ${tag.key} up`}
          disabled={busy || first}
          onClick={() => onMove(-1)}
        />
        <MoveButton
          direction="down"
          label={`Move ${tag.key} down`}
          disabled={busy || last}
          onClick={() => onMove(1)}
        />
      </span>

      <span className="row-main">
        <span className="tag-name" title={tag.key}>
          {tag.label.replace(/-/g, ' ')}
        </span>
        <span className="row-count">{linkWord(tag.linkCount)}</span>
      </span>

      <button
        type="button"
        className="icon-action"
        disabled={busy}
        aria-label={`Archive ${tag.key}`}
        title="Archive tag"
        onClick={() => onArchive(tag)}
      >
        <Icon name="archive" size={15} />
      </button>
      <button
        type="button"
        className="icon-action"
        data-danger=""
        disabled={busy}
        aria-label={`Delete ${tag.key}`}
        title="Delete tag…"
        onClick={() => onDelete(tag)}
      >
        <Icon name="trash" size={15} />
      </button>
    </li>
  )
}

function ArchivedRow({ tag, busy, onRestore }) {
  return (
    <li className="arch-row">
      <code className="row-key">{tag.key}</code>
      <span className="row-count">{linkWord(tag.linkCount)}</span>
      <button
        type="button"
        className="row-action"
        disabled={busy}
        aria-label={`Restore ${tag.key}`}
        onClick={() => onRestore(tag)}
      >
        Restore
      </button>
    </li>
  )
}

// The server line: where the shared copy lives and whether this browser is
// looking at it. It is a status, not a control, except for the one button that
// runs the same cycle on demand.
function syncState(sync) {
  switch (sync?.phase) {
    case 'idle':
      return 'up'
    case 'offline':
      return 'down'
    case 'error':
      return 'stuck'
    default:
      return 'busy'
  }
}

function syncWord(sync) {
  const host = sync?.host ?? '127.0.0.1:23001'
  const links = sync?.remote?.counts?.links
  switch (sync?.phase) {
    case 'idle':
      return `Server ${host} · ${links == null ? 'in step' : `${links} ${links === 1 ? 'link' : 'links'}`}`
    case 'saving':
      return `Server ${host} · writing…`
    case 'offline':
      return `Server ${host} · not answering`
    case 'error':
      return `Server ${host} · stopped`
    default:
      return `Server ${host} · reading…`
  }
}

export function Settings({ api, status, types, tags, archived, sync, onBack, onChanged }) {
  const [names, setNames] = useState({})
  const [draft, setDraft] = useState('')
  const [tagDraft, setTagDraft] = useState('')
  const [tagType, setTagType] = useState('')
  const [retire, setRetire] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [notice, setNotice] = useState(null)
  const typeLaneRef = useRef(null)
  const typeInputRef = useRef(null)
  const bodyRef = useRef(null)
  const panRef = useRef(null)

  // The popup shows two lanes and keeps the third one gesture away; an edge
  // fade says so, the way the board's pan does. It is written to a data
  // attribute rather than state, so scrolling never re-renders the lists.
  useEffect(() => {
    const body = bodyRef.current
    const pan = panRef.current
    if (!body || !pan) return

    const update = () => {
      pan.dataset.fade = fadeState({
        clientWidth: body.clientWidth,
        scrollWidth: body.scrollWidth,
        scrollLeft: body.scrollLeft,
      })
    }

    update()
    body.addEventListener('scroll', update, { passive: true })
    const observer = new ResizeObserver(update)
    observer.observe(body)
    return () => {
      body.removeEventListener('scroll', update)
      observer.disconnect()
    }
  }, [types.length, tags.length, archived.length])

  // Escape leaves Settings. The deletion dialog registers its own capture
  // handler and stops the event, so it closes alone while it is open.
  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === 'Escape') onBack()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [onBack])

  // A confirmation is a small thing: it fades out on its own rather than
  // sitting above the lanes and shifting them every time something is added.
  useEffect(() => {
    if (!notice) return undefined
    const timer = setTimeout(() => setNotice(null), 2800)
    return () => clearTimeout(timer)
  }, [notice])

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

  const moveType = (key, delta) => {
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

  // Order is per type: the board shows one group per type, so a tag only ever
  // moves inside that group. Siblings come from Settings' derived list, which
  // is already in authored order.
  const moveTag = (tag, delta) => {
    const siblings = tags.filter((row) => row.typeKey === tag.typeKey)
    const from = siblings.findIndex((row) => row.id === tag.id)
    const to = from + delta
    if (from < 0 || to < 0 || to >= siblings.length) return

    const order = [...siblings]
    order.splice(to, 0, order.splice(from, 1)[0])

    void run(async () => {
      for (const [index, row] of order.entries()) {
        const sort_order = (index + 1) * 10
        if (row.sortOrder !== sort_order) {
          await api.tags.update(row.id, { sort_order })
        }
      }
    })
  }

  const remove = (type) => setRetire({ kind: 'type', type })

  const setIcon = (type, icon) => {
    if (!icon || icon === type.icon) return
    void run(() => api.types.update(type.key, { icon }))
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

  const typeKey = types.some((type) => type.key === tagType)
    ? tagType
    : (types[0]?.key ?? '')
  const typeName = types.find((type) => type.key === typeKey)?.name ?? typeKey
  const tagSlug = coerceLabel(tagDraft)
  const canCreateTag = Boolean(typeKey) && isValidLabel(tagSlug)

  const createTag = (event) => {
    event.preventDefault()
    if (!canCreateTag) return
    void run(async () => {
      const { created } = await api.tags.create({ type_key: typeKey, label: tagSlug })
      setTagDraft('')
      setNotice(
        created
          ? `Added the ${typeKey}:${tagSlug} tag.`
          : `The ${typeKey}:${tagSlug} tag already exists.`,
      )
    })
  }

  // A draft is a smaller thing than the page: Escape clears it before the
  // document handler gets to close Settings.
  const clearOnEscape = (value, clear) => (event) => {
    if (event.key !== 'Escape' || !value) return
    event.stopPropagation()
    clear()
  }

  const focusTypeForm = () => {
    typeLaneRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'start' })
    requestAnimationFrame(() => typeInputRef.current?.focus())
  }

  // The Tags lane follows the Types lane's order, so moving a type also moves
  // its block of tags. Rows inside a block stay in their authored order.
  const tagGroups = useMemo(
    () =>
      types
        .map((type) => ({ type, rows: tags.filter((tag) => tag.typeKey === type.key) }))
        .filter((group) => group.rows.length > 0),
    [tags, types],
  )

  return (
    <div className="page settings-page">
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

      <div className="settings-pan" ref={panRef} data-fade="none">
        <span className="settings-edge start" aria-hidden="true" />
        <span className="settings-edge end" aria-hidden="true" />
        <main
          className="settings-body"
          ref={bodyRef}
          tabIndex={0}
          aria-label="Tags, types and archived tags"
        >
          <div className="settings-sync">
            <span className="dot" data-state={syncState(sync)} aria-hidden="true" />
            <span>{syncWord(sync)}</span>
            {sync?.notice && <span className="settings-sync-note">{sync.notice}</span>}
            <button
              type="button"
              className="row-action"
              onClick={() => void sync?.syncNow()}
              disabled={!sync?.configured}
            >
              Sync now
            </button>
          </div>
          {sync?.error && (
            <p className="settings-error" role="alert">
              {sync.error}
            </p>
          )}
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
          {notice && (
            <p className="settings-notice" role="status">
              {notice}
            </p>
          )}

          <div className="settings-lanes">
            <section className="settings-lane" aria-labelledby="settings-tags">
              <LaneHead
                id="settings-tags"
                name="Tags"
                count={tags.length}
                hint="Labels, ordered inside their type."
              />

              {types.length > 0 ? (
                <form className="composer" onSubmit={createTag}>
                  <div className="composer-row">
                    <label className="sr-only" htmlFor="new-tag-type">
                      Tag type
                    </label>
                    <span className="select-wrap">
                      <select
                        id="new-tag-type"
                        className="composer-select"
                        value={typeKey}
                        onChange={(event) => {
                          setTagType(event.target.value)
                          setNotice(null)
                        }}
                      >
                        {types.map((type) => (
                          <option key={type.key} value={type.key}>
                            {type.name}
                          </option>
                        ))}
                      </select>
                    </span>
                    <label className="sr-only" htmlFor="new-tag-label">
                      Tag label
                    </label>
                    <input
                      id="new-tag-label"
                      className="composer-field"
                      placeholder="New tag"
                      value={tagDraft}
                      spellCheck={false}
                      onChange={(event) => {
                        setTagDraft(event.target.value)
                        setNotice(null)
                      }}
                      onKeyDown={clearOnEscape(tagDraft, () => setTagDraft(''))}
                    />
                    <button
                      type="submit"
                      className="composer-add"
                      disabled={!canCreateTag || busy}
                      aria-label="Add tag"
                      title="Add tag"
                    >
                      <Icon name="plus" size={16} />
                    </button>
                  </div>
                  <p className="composer-note" aria-live="polite">
                    {!tagDraft.trim()
                      ? `New tag in ${typeName}`
                      : canCreateTag
                        ? `${typeKey}:${tagSlug}`
                        : 'Letters, digits or dashes'}
                  </p>
                </form>
              ) : (
                <div className="composer-empty">
                  <p>A tag lives inside a type. Add the first type, then come back.</p>
                  <button type="button" className="btn" onClick={focusTypeForm}>
                    Add a type
                  </button>
                </div>
              )}

              {tagGroups.length > 0 ? (
                <div className="tag-groups">
                  {tagGroups.map((group) => (
                    <section className="tag-group" key={group.type.key} aria-label={group.type.name}>
                      <h3 className="tag-group-name">
                        <span className="tag-group-label">{group.type.name}</span>
                        <span className="tag-group-count">{tagWord(group.rows.length)}</span>
                      </h3>
                      <ul className="tag-list">
                        {group.rows.map((tag, index) => (
                          <TagRow
                            key={tag.id}
                            tag={tag}
                            first={index === 0}
                            last={index === group.rows.length - 1}
                            busy={busy}
                            onMove={(delta) => moveTag(tag, delta)}
                            onArchive={(row) => void run(() => api.tags.archive(row.id))}
                            onDelete={(row) => setRetire({ kind: 'tag', tag: row })}
                          />
                        ))}
                      </ul>
                    </section>
                  ))}
                </div>
              ) : (
                <p className="lane-empty">
                  <Icon name="bookmark" size={15} />
                  {types.length === 0
                    ? 'No tags yet. A type has to exist first.'
                    : 'No tags yet. Add the first one above.'}
                </p>
              )}
            </section>

            <section className="settings-lane" ref={typeLaneRef} aria-labelledby="settings-types">
              <LaneHead
                id="settings-types"
                name="Types"
                count={types.length}
                hint="The namespace of every key."
              />

              <form className="composer" onSubmit={createType}>
                <div className="composer-row">
                  <label className="sr-only" htmlFor="new-type-name">
                    New type name
                  </label>
                  <input
                    id="new-type-name"
                    ref={typeInputRef}
                    className="composer-field"
                    placeholder="New type"
                    value={draft}
                    spellCheck={false}
                    onChange={(event) => {
                      setDraft(event.target.value)
                      setNotice(null)
                    }}
                    onKeyDown={clearOnEscape(draft, () => setDraft(''))}
                  />
                  <button
                    type="submit"
                    className="composer-add"
                    disabled={!canCreate || busy}
                    aria-label="Add type"
                    title="Add type"
                  >
                    <Icon name="plus" size={16} />
                  </button>
                </div>
                <p className="composer-note" aria-live="polite">
                  {!draft.trim()
                    ? 'The key is fixed once created'
                    : canCreate
                      ? `key: ${draftKey}`
                      : '2–24 letters, digits or dashes'}
                </p>
              </form>

              {types.length > 0 ? (
                <ul className="type-list">
                  {types.map((type, index) => (
                    <TypeRow
                      key={type.key}
                      type={type}
                      index={index}
                      last={index === types.length - 1}
                      busy={busy}
                      name={names[type.key] ?? type.name}
                      onName={(value) => setNames((all) => ({ ...all, [type.key]: value }))}
                      onCommit={() => rename(type)}
                      onMove={(delta) => moveType(type.key, delta)}
                      onDelete={() => remove(type)}
                      onIcon={(icon) => setIcon(type, icon)}
                    />
                  ))}
                </ul>
              ) : (
                <p className="lane-empty">
                  <Icon name="sort" size={15} />
                  No types yet. Add one above — a tag needs a type to live in.
                </p>
              )}
            </section>

            <section className="settings-lane" aria-labelledby="settings-archived">
              <LaneHead
                id="settings-archived"
                name="Archived"
                count={archived.length}
                hint="Restore a tag; its links never left."
              />

              {archived.length > 0 ? (
                <ul className="arch-list">
                  {archived.map((tag) => (
                    <ArchivedRow
                      key={tag.id}
                      tag={tag}
                      busy={busy}
                      onRestore={(row) => void run(() => api.tags.unarchive(row.id))}
                    />
                  ))}
                </ul>
              ) : (
                <p className="lane-empty">
                  <Icon name="archive" size={15} />
                  Nothing archived.
                </p>
              )}
            </section>
          </div>
        </main>
      </div>

      {retire && (
        <RetireDialog
          api={api}
          target={retire}
          tags={tags}
          onClose={() => setRetire(null)}
          onDone={async (message) => {
            setRetire(null)
            setNotice(message)
            await onChanged()
          }}
        />
      )}
    </div>
  )
}
