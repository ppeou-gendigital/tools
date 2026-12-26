import { IconFile, IconFolderOpen, IconHistory, IconSearch, IconX } from '@tabler/icons-react'
import { Tree } from './Tree.jsx'
import { FindPanel } from './FindPanel.jsx'

export function Sidebar({
  width,
  onWidthChange,
  workspaces,
  activeWorkspaceId,
  onSelectWorkspace,
  onOpenFolder,
  onReconnect,
  onCloseWorkspace,
  prefs,
  refreshToken,
  onRefresh,
  onOpenFile,
  onNewFile,
  onNewFolder,
  onRename,
  onDelete,
  docs,
  activeId,
  onSelectDoc,
  onCloseDoc,
  recents,
  onOpenRecent,
  findOpen,
  onToggleFind,
  onOpenMatch,
}) {
  const workspace = workspaces.find((entry) => entry.id === activeWorkspaceId) ?? workspaces[0] ?? null

  const startResize = (event) => {
    event.preventDefault()
    const startX = event.clientX
    const startWidth = width
    const onMove = (moveEvent) => {
      onWidthChange(Math.max(180, Math.min(520, startWidth + moveEvent.clientX - startX)))
    }
    const onUp = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
  }

  return (
    <aside className="sidebar" style={{ width }}>
      <div className="sidebar-head">
        <div className="sidebar-title">
          <span>Explorer</span>
          {workspaces.length > 1 ? (
            <select
              className="workspace-select"
              value={activeWorkspaceId ?? ''}
              onChange={(event) => onSelectWorkspace(event.target.value)}
              title="Workspace"
            >
              {workspaces.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.name}
                </option>
              ))}
            </select>
          ) : null}
        </div>
        <div className="sidebar-actions">
          <button className="icon-btn small" title="Find in files (⌘⇧F)" aria-label="Find in files" onClick={onToggleFind}>
            <IconSearch size={15} />
          </button>
          <button className="icon-btn small" title="Open folder" aria-label="Open folder" onClick={onOpenFolder}>
            <IconFolderOpen size={15} />
          </button>
          {workspace ? (
            <button
              className="icon-btn small"
              title="Remove workspace from sidebar"
              aria-label="Remove workspace"
              onClick={() => onCloseWorkspace(workspace.id)}
            >
              <IconX size={14} />
            </button>
          ) : null}
        </div>
      </div>

      {findOpen ? (
        <FindPanel
          workspace={workspace}
          prefs={prefs}
          openDocs={docs}
          onClose={onToggleFind}
          onOpenMatch={onOpenMatch}
        />
      ) : (
        <div className="sidebar-scroll">
          <section className="side-section">
            {workspace ? (
              <Tree
                workspace={workspace}
                prefs={prefs}
                refreshToken={refreshToken}
                dirtyPaths={
                  new Set(
                    docs
                      .filter((doc) => doc.path && doc.text !== doc.savedText)
                      .map((doc) => doc.path),
                  )
                }
                onOpenFile={onOpenFile}
                onReconnect={onReconnect}
                onNewFile={onNewFile}
                onNewFolder={onNewFolder}
                onRename={onRename}
                onDelete={onDelete}
                onRefresh={onRefresh}
              />
            ) : (
              <div className="side-empty">
                <p>Open a folder to browse and search local files.</p>
                <button className="btn small primary" onClick={onOpenFolder}>
                  <IconFolderOpen size={14} /> Open folder
                </button>
              </div>
            )}
          </section>

          <section className="side-section">
            <header className="side-head">
              <span>Open files</span>
              <span className="side-count">{docs.length}</span>
            </header>
            {docs.length === 0 ? <p className="panel-empty">No files open.</p> : null}
            {docs.map((doc) => (
              <div key={doc.id} className={`side-row ${doc.id === activeId ? 'active' : ''}`}>
                <button className="side-row-main" onClick={() => onSelectDoc(doc.id)} title={doc.path || doc.name}>
                  <IconFile size={13} />
                  <span className="side-row-name">{doc.name}</span>
                  {doc.text !== doc.savedText ? (
                    <span className="dirty-dot" title="Unsaved changes" aria-label="Unsaved changes" />
                  ) : null}
                </button>
                <button
                  className="side-row-close"
                  title="Close"
                  aria-label={`Close ${doc.name}`}
                  onClick={() => onCloseDoc(doc.id)}
                >
                  <IconX size={12} />
                </button>
              </div>
            ))}
          </section>

          <section className="side-section">
            <header className="side-head">
              <span>
                <IconHistory size={12} /> Recent
              </span>
            </header>
            {recents.length === 0 ? <p className="panel-empty">Nothing yet.</p> : null}
            {recents.slice(0, 12).map((recent) => (
              <button
                className="side-recent"
                key={recent.id}
                onClick={() => onOpenRecent(recent)}
                title={recent.path || recent.url || recent.name}
              >
                <span>{recent.name}</span>
                <small>{recent.path || recent.url || 'untitled'}</small>
              </button>
            ))}
          </section>
        </div>
      )}

      <div className="sidebar-resize" onPointerDown={startResize} role="separator" aria-orientation="vertical" />
    </aside>
  )
}
