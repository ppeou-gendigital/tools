import { useState } from 'react'
import { Modal } from './Dialog.jsx'

export function LanguageDialog({ docName, options, initialLanguageId, onCancel, onSet, onFormat }) {
  const initial =
    (options.some((entry) => entry.id === initialLanguageId) && initialLanguageId) ||
    options.find((entry) => entry.id === 'javascript')?.id ||
    options[0]?.id ||
    ''
  const [languageId, setLanguageId] = useState(initial)
  const choice = options.find((entry) => entry.id === languageId) ?? options[0]

  return (
    <Modal
      title="Language and format"
      subtitle={
        docName
          ? `${docName} has no Prettier formatter yet. Pick the language and parser for this buffer.`
          : 'Pick the language and Prettier parser for this buffer.'
      }
      onClose={onCancel}
      width={560}
      footer={
        <>
          <button className="btn ghost" onClick={onCancel}>
            Cancel
          </button>
          <button className="btn" disabled={!choice} onClick={() => choice && onSet(choice)}>
            Set language only
          </button>
          <button className="btn primary" disabled={!choice} onClick={() => choice && onFormat(choice)}>
            Format
          </button>
        </>
      }
    >
      <div className="form">
        <label htmlFor="format-language">Language / Prettier parser</label>
        <select
          id="format-language"
          name="format-language"
          value={languageId}
          onChange={(event) => setLanguageId(event.target.value)}
        >
          {options.map((entry) => (
            <option value={entry.id} key={entry.id}>
              {entry.label}
            </option>
          ))}
        </select>
        <div className="format-note">
          <span className="pill">{choice?.parser ?? 'none'}</span>
          <span>
            Prettier will parse this buffer as <strong>{choice?.label}</strong>. The choice also sets
            syntax highlighting for the file.
          </span>
        </div>
        <p className="form-hint">
          You can change the language later from the status bar at the bottom of the page. Formatting
          is still one undo step.
        </p>
      </div>
    </Modal>
  )
}
