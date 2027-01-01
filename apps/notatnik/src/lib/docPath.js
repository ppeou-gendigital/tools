// The File System Access API never exposes a file's real disk path, only a
// handle. What notatnik does know is which workspace (folder) a file came from
// and its path inside that folder. Show that combination so a file at the
// workspace root is still identifiable as "<folder>/<file>".

function workspaceFor(doc, workspaces) {
  const id = doc?.source?.workspaceId
  if (!id) return null
  return workspaces?.find((workspace) => workspace.id === id) ?? null
}

export function docPathLabel(doc, workspaces = []) {
  if (!doc) return ''
  const workspace = workspaceFor(doc, workspaces)
  const relative = doc.path ?? ''
  if (workspace?.name) {
    if (!relative) return doc.name ?? workspace.name
    if (relative === workspace.name || relative.startsWith(`${workspace.name}/`)) return relative
    return `${workspace.name}/${relative}`
  }
  if (relative) return relative
  return doc.name ?? ''
}

export function docPathTooltip(doc, workspaces = [], { dirty = false } = {}) {
  if (!doc) return ''
  const workspace = workspaceFor(doc, workspaces)
  const label = docPathLabel(doc, workspaces)
  const lines = [label]
  if (workspace?.name && !doc.path) lines.push(workspace.name)
  if (doc.source?.kind === 'url' && doc.source.url && doc.source.url !== label) {
    lines.push(doc.source.url)
  }
  if (doc.source?.kind === 'disk' && !workspace) {
    lines.push('Opened outside a folder — Chrome does not expose the disk path')
  }
  if (doc.source?.kind === 'untitled') lines.push('Not saved to disk')
  if (dirty) lines.push('Unsaved changes')
  return lines.join('\n')
}
