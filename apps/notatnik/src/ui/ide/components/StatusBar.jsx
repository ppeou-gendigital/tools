import { IconDeviceFloppy } from '@tabler/icons-react'
import { ENCODINGS, byteLength, formatBytes } from '../../../lib/encoding.js'
import { LANGUAGE_CHOICES } from '../../../lib/languages.js'
import { isDirty } from '../../../lib/session.js'

const ENCODING_OPTIONS = [
  ...ENCODINGS.map((entry) => ({ value: `${entry.id}:no`, label: entry.label })),
  { value: 'utf-8:yes', label: 'UTF-8 with BOM' },
  { value: 'utf-16le:yes', label: 'UTF-16 LE with BOM' },
  { value: 'utf-16be:yes', label: 'UTF-16 BE with BOM' },
]

function findEncodingOption(doc) {
  const wanted = `${doc.encoding}:${doc.bom ? 'yes' : 'no'}`
  if (ENCODING_OPTIONS.some((option) => option.value === wanted)) return wanted
  return `${doc.encoding}:no`
}

export function StatusBar({
  doc,
  path,
  pathTitle,
  cursor,
  prefs,
  onPrefsChange,
  onEncodingChange,
  onEolChange,
  onLanguageChange,
  saving = false,
  home = false,
  openCount = 0,
  onSave,
}) {
  if (home) {
    return (
      <footer className="statusbar">
        <span className="status-item">Welcome</span>
        <span className="status-spacer" />
        <span className="status-item muted">
          {openCount} {openCount === 1 ? 'file' : 'files'} open · pick a tab to return
        </span>
      </footer>
    )
  }

  if (!doc) {
    return (
      <footer className="statusbar">
        <span className="status-item muted">No file open</span>
      </footer>
    )
  }

  const dirty = isDirty(doc)
  const bytes = byteLength(doc.text, doc.encoding)
  const saveState = saving
    ? 'saving'
    : dirty
      ? 'dirty'
      : doc.source?.kind === 'disk'
        ? 'saved'
        : 'not-saved'

  return (
    <footer className="statusbar">
      <span className="status-item path" title={pathTitle || path || doc.path || doc.name}>
        {doc.readOnly ? 'read-only · ' : ''}
        {path || doc.path || doc.source?.kind || 'untitled'}
      </span>
      <span className="status-spacer" />
      <label className="status-select status-language" title="Language / formatter">
        <span className="sr-only">Language</span>
        <select
          name="language"
          value={doc.language?.id ?? 'text'}
          onChange={(event) => onLanguageChange(event.target.value)}
        >
          {LANGUAGE_CHOICES.map((choice) => (
            <option value={choice.id} key={choice.id}>
              {choice.label}
            </option>
          ))}
        </select>
      </label>
      <label className="status-select" title="Encoding">
        <span className="sr-only">Encoding</span>
        <select name="encoding" value={findEncodingOption(doc)} onChange={(event) => onEncodingChange(event.target.value)}>
          {ENCODING_OPTIONS.map((option) => (
            <option value={option.value} key={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
      <label className="status-select" title="Line endings">
        <span className="sr-only">Line endings</span>
        <select name="eol" value={doc.eol} onChange={(event) => onEolChange(event.target.value)}>
          <option value="lf">LF</option>
          <option value="crlf">CRLF</option>
          <option value="cr">CR</option>
        </select>
      </label>
      <label className="status-select" title="Indentation">
        <span className="sr-only">Indentation</span>
        <select
          name="indentation"
          value={`${prefs.insertSpaces ? 'spaces' : 'tabs'}:${prefs.tabSize}`}
          onChange={(event) => {
            const [kind, size] = event.target.value.split(':')
            onPrefsChange({ insertSpaces: kind === 'spaces', tabSize: Number(size) })
          }}
        >
          <option value="spaces:2">Spaces: 2</option>
          <option value="spaces:4">Spaces: 4</option>
          <option value="spaces:8">Spaces: 8</option>
          <option value="tabs:2">Tabs: 2</option>
          <option value="tabs:4">Tabs: 4</option>
        </select>
      </label>
      {cursor ? (
        <span className="status-item mono">
          Ln {cursor.line}, Col {cursor.column}
          {cursor.selectionLength
            ? ` · ${cursor.selectionLength} sel / ${cursor.selectedLines} ln`
            : ` · ${cursor.lines} ln`}
        </span>
      ) : null}
      <span className="status-item mono">{formatBytes(bytes)}</span>
      <button
        className={`status-save status-${saveState}`}
        onClick={onSave}
        disabled={saving}
        title={
          saveState === 'saving'
            ? 'Saving changes…'
            : dirty
              ? 'Unsaved changes — save (⌘S)'
              : doc.source?.kind === 'disk'
                ? 'No unsaved changes'
                : 'This buffer has no file on disk yet'
        }
      >
        {saving ? (
          <span className="status-spinner" aria-hidden="true" />
        ) : saveState === 'dirty' ? (
          <span className="status-unsaved-dot" aria-hidden="true" />
        ) : (
          <IconDeviceFloppy size={13} />
        )}
        {saveState === 'saving'
          ? 'Saving…'
          : saveState === 'dirty'
            ? 'Unsaved'
            : saveState === 'saved'
              ? 'Saved'
              : 'Not saved to disk'}
      </button>
    </footer>
  )
}
