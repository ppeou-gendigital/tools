import { useRef } from 'react'
import {
  IconArrowsExchange,
  IconBraces,
  IconDeviceFloppy,
  IconEye,
  IconEyeOff,
  IconFilePlus,
  IconFolderOpen,
  IconLink,
  IconWand,
  IconArrowsDiff,
  IconArrowLeft,
} from '@tabler/icons-react'
import { CodeMirrorHost } from '../editor/CodeMirrorHost.jsx'
import { MarkdownPreview } from './MarkdownPreview.jsx'
import { splitPath } from '../../../lib/paths.js'

function Breadcrumb({ doc }) {
  if (!doc) return null
  const parts = doc.path ? splitPath(doc.path) : [doc.name]
  return (
    <div className="breadcrumb" title={doc.path || doc.name}>
      {parts.map((part, index) => (
        <span key={`${part}-${index}`} className="crumb">
          {part}
          {index < parts.length - 1 ? <span className="crumb-sep">/</span> : null}
        </span>
      ))}
      {doc.source?.kind === 'url' ? <span className="pill">url</span> : null}
      {doc.readOnly ? <span className="pill">read-only</span> : null}
    </div>
  )
}

export function Welcome({
  activeDoc,
  onReturn,
  onNew,
  onOpenFile,
  onOpenFolder,
  onOpenUrl,
  onCompare,
  onCompareUrls,
  recents,
  onOpenRecent,
}) {
  return (
    <div className="welcome">
      <div className="welcome-inner">
        {activeDoc ? (
          <div className="welcome-return">
            <button className="btn small" onClick={onReturn}>
              <IconArrowLeft size={14} /> Back to {activeDoc.name}
            </button>
          </div>
        ) : null}
        <img src={`${import.meta.env.BASE_URL}icons/icon.svg`} alt="" width={44} height={44} />
        <h1>notatnik</h1>
        <p className="welcome-sub">A local-first editor for files in your browser tab.</p>
        <div className="welcome-actions">
          <button className="welcome-card" onClick={onNew}>
            <IconFilePlus size={20} />
            <strong>New file</strong>
            <small>Untitled buffer, saved when you choose</small>
          </button>
          <button className="welcome-card" onClick={onOpenFile}>
            <IconBraces size={20} />
            <strong>Open file</strong>
            <small>Pick files from disk</small>
          </button>
          <button className="welcome-card" onClick={onOpenFolder}>
            <IconFolderOpen size={20} />
            <strong>Open folder</strong>
            <small>Browse, search and save in place</small>
          </button>
          <button className="welcome-card" onClick={onOpenUrl}>
            <IconLink size={20} />
            <strong>Open URL</strong>
            <small>Read a remote file by address</small>
          </button>
          <button className="welcome-card" onClick={onCompare}>
            <IconArrowsDiff size={20} />
            <strong>Compare</strong>
            <small>Two files side by side</small>
          </button>
          <button className="welcome-card" onClick={onCompareUrls}>
            <IconArrowsExchange size={20} />
            <strong>Compare URLs</strong>
            <small>Diff the parameters of two links</small>
          </button>
        </div>
        {recents.length ? (
          <div className="welcome-recents">
            <h2>Recent</h2>
            {recents.slice(0, 8).map((recent) => (
              <button key={recent.id} className="welcome-recent" onClick={() => onOpenRecent(recent)}>
                <span>{recent.name}</span>
                <small>{recent.path || recent.url || 'untitled'}</small>
              </button>
            ))}
          </div>
        ) : null}
        <p className="welcome-note">
          Files stay on your machine. Open a folder to enable the file tree and find-in-files.
        </p>
      </div>
    </div>
  )
}

export function EditorArea({
  doc,
  prefs,
  onUpdate,
  onSave,
  onFormat,
  onReady,
  previewOpen,
  onTogglePreview,
  workspace,
  onOpenPath,
  compare,
  splitPercent,
  onSplitChange,
  onCompare,
}) {
  const areaRef = useRef(null)

  const startSplit = (event) => {
    event.preventDefault()
    const bounds = areaRef.current?.getBoundingClientRect()
    if (!bounds) return
    const onMove = (moveEvent) => {
      const percent = ((moveEvent.clientX - bounds.left) / bounds.width) * 100
      onSplitChange(Math.max(20, Math.min(80, percent)))
    }
    const onUp = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
  }

  if (!doc) return null

  const showPreview = previewOpen && doc.language?.id === 'markdown'

  return (
    <section className="editor-area" ref={areaRef}>
      <div className="editor-toolbar">
        <Breadcrumb doc={doc} />
        <span className="editor-toolbar-spacer" />
        <button className="icon-btn" title="Format document (⇧⌥F)" aria-label="Format document" onClick={onFormat}>
          <IconWand size={16} />
        </button>
        <button
          className={`icon-btn ${showPreview ? 'active' : ''}`}
          title="Markdown preview"
          aria-label="Toggle preview"
          onClick={onTogglePreview}
          disabled={doc.language?.id !== 'markdown'}
        >
          {showPreview ? <IconEyeOff size={16} /> : <IconEye size={16} />}
        </button>
        <button className="icon-btn" title="Save (⌘S)" aria-label="Save" onClick={onSave}>
          <IconDeviceFloppy size={16} />
        </button>
        {onCompare ? (
          <button className="icon-btn" title="Compare…" aria-label="Compare" onClick={onCompare}>
            <IconArrowsDiff size={16} />
          </button>
        ) : null}
      </div>

      <div className={`editor-body ${showPreview ? 'with-preview' : ''}`}>
        <div
          className="editor-pane"
          style={{ display: compare ? 'none' : undefined, flexBasis: showPreview ? `${splitPercent}%` : '100%' }}
        >
          <CodeMirrorHost
            doc={doc}
            prefs={prefs}
            onUpdate={onUpdate}
            onSave={onSave}
            onFormat={onFormat}
            onReady={onReady}
          />
        </div>
        {showPreview ? (
          <>
            <div className="split-handle" onPointerDown={startSplit} role="separator" aria-orientation="vertical" />
            <div className="preview-pane" style={{ flexBasis: `${100 - splitPercent}%` }}>
              <MarkdownPreview text={doc.text} doc={doc} workspace={workspace} onOpenPath={onOpenPath} />
            </div>
          </>
        ) : null}
      </div>
    </section>
  )
}
