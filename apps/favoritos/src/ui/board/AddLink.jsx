// The manual save: a URL, a title and tags. The extension reaches this through
// the context menu and the popup; the installed web app has neither, so the
// board carries the form itself.
//
// Tags use the app's own `type:label` vocabulary. Existing tags are reused, a
// missing one is created under an existing type, and an unknown type is reported
// instead of invented.

import { useEffect, useRef, useState } from 'react'
import { Icon } from './icons.jsx'

export function looksLikeUrl(value) {
  return /^https?:\/\//i.test(String(value ?? '').trim())
}

// The share sheet sends `text` as free-form text, so the URL is taken from it.
export function urlFromText(value) {
  const match = String(value ?? '').match(/https?:\/\/[^\s]+/i)
  return match ? match[0] : ''
}

export function parseTagEntries(value) {
  return String(value ?? '')
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean)
}

export function AddLink({ api, seed, types = [], onClose, onSaved }) {
  const [url, setUrl] = useState(seed?.url ?? '')
  const [title, setTitle] = useState(seed?.title ?? '')
  const [tags, setTags] = useState('')
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState(null)
  const urlRef = useRef(null)

  useEffect(() => {
    urlRef.current?.focus()
  }, [])

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  async function submit(event) {
    event.preventDefault()
    if (busy) return
    setError(null)
    setNote(null)

    const target = url.trim()
    if (!looksLikeUrl(target)) {
      setError('Use an http(s) URL.')
      return
    }

    setBusy(true)
    try {
      const tagKeys = []
      for (const entry of parseTagEntries(tags)) {
        const at = entry.indexOf(':')
        const typeKey = at === -1 ? '' : entry.slice(0, at).trim()
        const label = at === -1 ? '' : entry.slice(at + 1).trim()
        if (!typeKey || !label) {
          throw new Error(`"${entry}" should be type:label, like work:jira`)
        }
        const { tag } = await api.tags.create({ type_key: typeKey, label })
        tagKeys.push(`${tag.type_key}:${tag.label}`)
      }

      const saved = await api.bookmarks.save({
        url: target,
        title: title.trim(),
        ...(tagKeys.length > 0 ? { tag_keys: tagKeys } : {}),
      })

      if (!saved.created) {
        setNote('That link is already saved.')
        setBusy(false)
        return
      }
      onSaved?.(saved.bookmark)
      onClose()
    } catch (cause) {
      setError(String(cause?.message ?? cause))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      className="sheet-veil"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <form
        className="sheet add-link"
        onSubmit={submit}
        aria-label="Add a link"
        noValidate
      >
        <header className="sheet-head">
          <div>
            <h2 className="sheet-title">Add a link</h2>
            <p className="sheet-sub">
              Tags are <code>type:label</code>, comma separated — <code>work:jira</code>,{' '}
              <code>read:css</code>.
            </p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <Icon name="close" />
          </button>
        </header>

        <div className="sheet-body">
          <label className="add-field">
            <span>URL</span>
            <input
              ref={urlRef}
              type="url"
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              placeholder="https://…"
              spellCheck={false}
              autoComplete="off"
              required
            />
          </label>
          <label className="add-field">
            <span>Title</span>
            <input
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Optional"
              autoComplete="off"
            />
          </label>
          <label className="add-field">
            <span>Tags</span>
            <input
              value={tags}
              onChange={(event) => setTags(event.target.value)}
              placeholder="work:jira, read:css"
              autoComplete="off"
              spellCheck={false}
            />
          </label>
          {note && <p className="add-note">{note}</p>}
          {types.length > 0 ? (
            <p className="add-hint">
              Known types: {types.map((type) => type.name ?? type.key).join(', ')}
            </p>
          ) : (
            <p className="add-hint">Tags need a type first — create one in Settings → Types.</p>
          )}
          {error && (
            <p className="add-error" role="alert">
              {error}
            </p>
          )}
        </div>

        <footer className="add-foot">
          <button type="button" className="row-action" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="add-save" disabled={busy}>
            {busy ? 'Saving…' : 'Save link'}
          </button>
        </footer>
      </form>
    </div>
  )
}
