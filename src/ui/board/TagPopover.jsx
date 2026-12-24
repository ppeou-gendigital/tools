// One link's tags, edited where they are read. The panel is the tag sheet's
// body narrowed to a single link: the same grouped choices (checked when this
// link has them), the same writes through `bookmarks.update`, and the same
// composer, because creating a tag and applying it is one step everywhere.
//
// It is anchored to the + chip with fixed positioning: the list's scroll box
// would clip an absolutely positioned panel, and a row near the bottom would
// never show it. A panel that does not fit below opens upward instead.

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { coerceLabel, isValidLabel } from '../../api/core/slug.js'
import { planTags, tagChoices } from './picker.js'
import { Icon } from './icons.jsx'
import { TypeMark } from './TypeMark.jsx'

const GAP = 6
const MARGIN = 8

export function TagPopover({ api, row, anchorEl, types = [], tags = [], bookmarks = [], onClose, onChanged }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [filter, setFilter] = useState('')
  const [chosenType, setChosenType] = useState('')
  const [label, setLabel] = useState('')
  const [place, setPlace] = useState(null)
  const panelRef = useRef(null)
  const filterRef = useRef(null)

  const liveTypes = useMemo(
    () =>
      types
        .filter((type) => !type.deleted_at)
        .sort((a, b) => a.sort_order - b.sort_order || a.key.localeCompare(b.key)),
    [types],
  )

  const groups = useMemo(
    () => tagChoices({ types, tags, bookmarks, selectedIds: [row.id] }),
    [types, tags, bookmarks, row.id],
  )

  const typeKey = liveTypes.some((type) => type.key === chosenType)
    ? chosenType
    : (liveTypes[0]?.key ?? '')

  const labelSlug = coerceLabel(label)
  const canCreate = Boolean(typeKey) && isValidLabel(labelSlug)
  const tagCount = groups.reduce((sum, group) => sum + group.tags.length, 0)
  const needle = filter.trim().toLowerCase()

  const visibleGroups = useMemo(() => {
    if (!needle) return groups
    return groups
      .map((group) => ({
        ...group,
        tags: group.tags.filter(
          (choice) =>
            choice.label.toLowerCase().includes(needle) || group.name.toLowerCase().includes(needle),
        ),
      }))
      .filter((group) => group.tags.length > 0)
  }, [groups, needle])

  // Measure once, on open: the panel is capped by CSS, and a filter that
  // shortens it later keeps the same edge pinned to the anchor.
  useLayoutEffect(() => {
    const panel = panelRef.current
    if (!panel || !anchorEl) return
    const rect = anchorEl.getBoundingClientRect()
    const height = panel.offsetHeight
    const width = panel.offsetWidth
    const below = window.innerHeight - rect.bottom - GAP - MARGIN
    const above = rect.top - GAP - MARGIN
    const up = below < height && above > below
    const left = Math.min(Math.max(MARGIN, rect.right - width), window.innerWidth - width - MARGIN)
    setPlace(
      up
        ? { left, bottom: window.innerHeight - rect.top + GAP }
        : { left, top: rect.bottom + GAP },
    )
  }, [anchorEl])

  useEffect(() => {
    const panel = panelRef.current
    if (filterRef.current) filterRef.current.focus()
    else panel?.focus()
  }, [])

  useEffect(() => {
    const onPointerDown = (event) => {
      if (panelRef.current?.contains(event.target)) return
      // The + chip is the trigger: pressing it again closes, so the toggle's
      // click is not read as an outside press first.
      if (anchorEl?.contains(event.target)) return
      onClose()
    }
    const onKeyDown = (event) => {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      onClose()
    }
    // A scroll anywhere moves the anchor, so the panel goes with it. Scrolling
    // inside the panel's own body is not that: it must stay open.
    const onMove = (event) => {
      if (event?.type === 'scroll' && panelRef.current?.contains(event.target)) return
      onClose()
    }

    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown, true)
    window.addEventListener('scroll', onMove, true)
    window.addEventListener('resize', onMove)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown, true)
      window.removeEventListener('scroll', onMove, true)
      window.removeEventListener('resize', onMove)
    }
  }, [anchorEl, onClose])

  const run = async (action) => {
    setBusy(true)
    setError(null)
    try {
      await action()
      await onChanged()
    } catch (cause) {
      setError(String(cause?.message ?? cause))
    } finally {
      setBusy(false)
    }
  }

  // The whole key set comes from the record, not from the visible chips, so a
  // tag this link still holds but the board hides is not dropped on the way.
  const apply = async (adds, removes) => {
    const plan = planTags({ bookmarks, selectedIds: [row.id], adds, removes })
    for (const step of plan) {
      await api.bookmarks.update(step.id, { tag_keys: step.tag_keys })
    }
  }

  const toggle = (choice) =>
    void run(() =>
      choice.state === 'all' ? apply([], [choice.key]) : apply([choice.key], []),
    )

  const createTag = (event) => {
    event.preventDefault()
    if (!canCreate) return
    const key = `${typeKey}:${labelSlug}`
    void run(async () => {
      await api.tags.create({ type_key: typeKey, label: labelSlug })
      await apply([key], [])
      setLabel('')
    })
  }

  return (
    <div
      className="tag-pop"
      role="dialog"
      aria-label={`Tags for ${row.name}`}
      tabIndex={-1}
      ref={panelRef}
      style={
        place
          ? { ...place, visibility: 'visible' }
          : { left: MARGIN, top: MARGIN, visibility: 'hidden' }
      }
    >
      <header className="tag-pop-head">
        <span className="tag-pop-title">Tags</span>
        <button
          type="button"
          className="icon-btn"
          aria-label="Close the tag picker"
          title="Close"
          onClick={onClose}
        >
          <Icon name="close" size={13} />
        </button>
      </header>

      <div className="tag-pop-body">
        {error && (
          <p className="tag-pop-error" role="alert">
            {error}
          </p>
        )}

        {tagCount > 8 && (
          <input
            ref={filterRef}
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
                {group.tags.map((choice) => (
                  <button
                    type="button"
                    className="tag-chip"
                    key={choice.key}
                    data-state={choice.state === 'all' ? 'all' : 'none'}
                    role="checkbox"
                    aria-checked={choice.state === 'all'}
                    disabled={busy}
                    title={
                      choice.state === 'all'
                        ? `Remove ${choice.key} from this link`
                        : `Add ${choice.key} to this link`
                    }
                    onClick={() => toggle(choice)}
                  >
                    <span className="chip-mark" aria-hidden="true">
                      {choice.state === 'all' ? <Icon name="check" size={11} /> : ''}
                    </span>
                    <span className="chip-label">{choice.label.replace(/-/g, ' ')}</span>
                  </button>
                ))}
              </div>
            </section>
          ))
        ) : (
          <p className="tag-pop-empty">
            {tagCount === 0
              ? liveTypes.length === 0
                ? 'No types yet. A tag lives inside a type — make the first one in Settings.'
                : 'No tags yet in these types. Make the first one below.'
              : `No tags match “${filter.trim()}”.`}
          </p>
        )}
      </div>

      {liveTypes.length > 0 && (
        <form className="composer tag-pop-composer" onSubmit={createTag}>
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
              disabled={!canCreate || busy}
              aria-label="Create the tag and put it on this link"
              title="Create and apply"
            >
              <Icon name="plus" size={15} />
            </button>
          </div>
          <p className="composer-note" aria-live="polite">
            {!label.trim()
              ? `New tag in ${liveTypes.find((type) => type.key === typeKey)?.name ?? typeKey}`
              : canCreate
                ? `${typeKey}:${labelSlug} · on this link`
                : 'letters, digits or dashes'}
          </p>
        </form>
      )}
    </div>
  )
}
