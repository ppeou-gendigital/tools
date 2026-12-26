import { useEffect, useRef, useState } from 'react'
import {
  IconAlertTriangle,
  IconBraces,
  IconChevronDown,
  IconChevronRight,
  IconDots,
  IconFile,
  IconFileCode,
  IconFileText,
  IconFolder,
  IconFolderOpen,
  IconPhoto,
  IconPlus,
  IconRefresh,
} from '@tabler/icons-react'
import { extname } from '../../../lib/paths.js'
import { listDirectory } from '../../../platform/fsa.js'

const CODE = new Set([
  'js', 'mjs', 'cjs', 'jsx', 'ts', 'tsx', 'css', 'scss', 'less', 'html', 'htm', 'vue',
  'svelte', 'astro', 'py', 'rb', 'go', 'rs', 'java', 'c', 'h', 'cpp', 'hpp', 'php', 'sh',
  'bash', 'zsh', 'sql', 'xml', 'graphql', 'gql', 'prisma',
])

function FileIcon({ name }) {
  const ext = extname(name)
  if (ext === 'json' || ext === 'jsonc' || ext === 'json5') return <IconBraces size={14} />
  if (ext === 'svg' || ext === 'png' || ext === 'jpg' || ext === 'gif') return <IconPhoto size={14} />
  if (ext === 'md' || ext === 'txt' || ext === 'log') return <IconFileText size={14} />
  if (CODE.has(ext)) return <IconFileCode size={14} />
  return <IconFile size={14} />
}

export function Tree({
  workspace,
  prefs,
  refreshToken,
  dirtyPaths = new Set(),
  onOpenFile,
  onReconnect,
  onNewFile,
  onNewFolder,
  onRename,
  onDelete,
  onRefresh,
}) {
  const [children, setChildren] = useState(new Map())
  const [expanded, setExpanded] = useState(() => new Set(['']))
  const [loading, setLoading] = useState(new Set())
  const [menuFor, setMenuFor] = useState(null)
  const rootRef = useRef(null)

  useEffect(() => {
    setChildren(new Map())
    setExpanded(new Set(['']))
    setMenuFor(null)
  }, [workspace?.id])

  useEffect(() => {
    if (!workspace?.handle) return
    let cancelled = false

    const load = async (path, handle) => {
      setLoading((current) => new Set(current).add(path))
      try {
        const entries = await listDirectory(handle, {
          ignores: prefs.ignores,
          hidden: prefs.showHidden,
          path,
        })
        if (!cancelled) {
          setChildren((current) => new Map(current).set(path, entries))
        }
      } catch (error) {
        if (!cancelled) {
          setChildren((current) => new Map(current).set(path, []))
          console.warn('notatnik: could not read a folder', path, error)
        }
      } finally {
        if (!cancelled) {
          setLoading((current) => {
            const next = new Set(current)
            next.delete(path)
            return next
          })
        }
      }
    }

    void load('', workspace.handle)
    for (const path of expanded) {
      if (!children.get(path)?.length) continue
      void load(path, workspace.handle)
    }
    return () => {
      cancelled = true
    }
    // refreshToken deliberately reloads every expanded folder.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspace?.id, workspace?.handle, refreshToken, prefs.showHidden])

  useEffect(() => {
    const onPointerDown = (event) => {
      if (!rootRef.current?.contains(event.target)) setMenuFor(null)
    }
    document.addEventListener('mousedown', onPointerDown)
    return () => document.removeEventListener('mousedown', onPointerDown)
  }, [])

  const toggle = async (path, handle) => {
    if (expanded.has(path)) {
      setExpanded((current) => {
        const next = new Set(current)
        next.delete(path)
        return next
      })
      return
    }
    setExpanded((current) => new Set(current).add(path))
    if (!children.has(path)) {
      setLoading((current) => new Set(current).add(path))
      try {
        const entries = await listDirectory(handle, {
          ignores: prefs.ignores,
          hidden: prefs.showHidden,
          path,
        })
        setChildren((current) => new Map(current).set(path, entries))
      } finally {
        setLoading((current) => {
          const next = new Set(current)
          next.delete(path)
          return next
        })
      }
    }
  }

  const reload = async (path) => {
    if (!workspace?.handle) return
    const handle = path ? await getDirHandle(workspace.handle, path) : workspace.handle
    if (!handle) return
    try {
      const entries = await listDirectory(handle, {
        ignores: prefs.ignores,
        hidden: prefs.showHidden,
        path,
      })
      setChildren((current) => new Map(current).set(path, entries))
    } catch {
      // Deleting the folder is a valid reason for this to fail.
    }
  }

  const rowActions = (entry) => {
    const isDir = entry.kind === 'directory'
    return (
      <>
        {isDir ? (
          <>
            <button
              className="tree-action"
              title="New file in this folder"
              onClick={(event) => {
                event.stopPropagation()
                setMenuFor(null)
                onNewFile(entry.path)
              }}
            >
              <IconPlus size={13} />
            </button>
            <button
              className="tree-action"
              title="New folder in this folder"
              onClick={(event) => {
                event.stopPropagation()
                setMenuFor(null)
                onNewFolder(entry.path)
              }}
            >
              <IconFolder size={13} />
            </button>
          </>
        ) : null}
        <button
          className="tree-action"
          title="More"
          onClick={(event) => {
            event.stopPropagation()
            setMenuFor(menuFor === entry.path ? null : entry.path)
          }}
        >
          <IconDots size={14} />
        </button>
        {menuFor === entry.path ? (
          <div className="tree-menu" onClick={(event) => event.stopPropagation()}>
            <button
              onClick={() => {
                setMenuFor(null)
                onRename(entry)
              }}
            >
              Rename…
            </button>
            <button
              className="danger"
              onClick={() => {
                setMenuFor(null)
                onDelete(entry)
              }}
            >
              Delete…
            </button>
          </div>
        ) : null}
      </>
    )
  }

  const renderEntries = (path, depth) => {
    const entries = children.get(path)
    if (!entries) {
      return loading.has(path) ? <div className="tree-loading" style={{ paddingLeft: 16 + depth * 14 }}>Loading…</div> : null
    }
    return entries.map((entry) => {
      const isDir = entry.kind === 'directory'
      const isOpen = expanded.has(entry.path)
      return (
        <div className="tree-row-wrap" key={entry.path}>
          <button
            className={`tree-row ${isDir ? 'dir' : 'file'}`}
            style={{ paddingLeft: 8 + depth * 14 }}
            title={entry.path}
            onClick={() => (isDir ? toggle(entry.path, entry.handle) : onOpenFile(workspace, entry))}
          >
            {isDir ? (
              isOpen ? (
                <IconChevronDown size={13} className="tree-chevron" />
              ) : (
                <IconChevronRight size={13} className="tree-chevron" />
              )
            ) : (
              <span className="tree-chevron" />
            )}
            {isDir ? (
              isOpen ? <IconFolderOpen size={14} className="tree-icon" /> : <IconFolder size={14} className="tree-icon" />
            ) : (
              <span className="tree-icon">
                <FileIcon name={entry.name} />
              </span>
            )}
            <span className="tree-name">{entry.name}</span>
            {dirtyPaths.has(entry.path) ? (
              <span className="tree-dirty" title="Unsaved changes" aria-label="Unsaved changes" />
            ) : null}
          </button>
          <span className="tree-actions">{rowActions(entry)}</span>
          {isDir && isOpen ? renderEntries(entry.path, depth + 1) : null}
        </div>
      )
    })
  }

  if (!workspace) {
    return <p className="panel-empty">No folder open.</p>
  }

  return (
    <div className="tree" ref={rootRef}>
      <div className="tree-root">
        <span className="tree-root-name" title={workspace.name}>
          <IconFolderOpen size={15} />
          {workspace.name}
        </span>
        <span className="tree-actions always">
          <button className="tree-action" title="New file" onClick={() => onNewFile('')}>
            <IconPlus size={13} />
          </button>
          <button className="tree-action" title="Refresh" onClick={onRefresh}>
            <IconRefresh size={13} />
          </button>
        </span>
      </div>
      {workspace.needsPermission ? (
        <div className="tree-permission">
          <IconAlertTriangle size={14} />
          <span>Access needs confirmation after a restart.</span>
          <button className="btn small primary" onClick={() => onReconnect(workspace)}>
            Reconnect
          </button>
        </div>
      ) : null}
      {children.get('') ? (
        renderEntries('', 0)
      ) : (
        <div className="tree-loading">
          <span className="spinner" /> Reading folder…
        </div>
      )}
    </div>
  )
}

async function getDirHandle(root, path) {
  let directory = root
  for (const part of path.split('/').filter(Boolean)) {
    try {
      directory = await directory.getDirectoryHandle(part)
    } catch {
      return null
    }
  }
  return directory
}
