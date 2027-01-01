// Paths are stored with forward slashes, relative to a workspace root. The
// workspace root itself is the empty string.

export function normalizePath(input) {
  const raw = String(input ?? '').replace(/\\/g, '/')
  const parts = []
  for (const part of raw.split('/')) {
    if (!part || part === '.') continue
    if (part === '..') {
      parts.pop()
      continue
    }
    parts.push(part)
  }
  return parts.join('/')
}

export function joinPath(base, name) {
  const left = normalizePath(base)
  const right = normalizePath(name)
  if (!left) return right
  if (!right) return left
  return normalizePath(`${left}/${name}`)
}

export function splitPath(path) {
  const normalized = normalizePath(path)
  return normalized ? normalized.split('/') : []
}

export function dirname(path) {
  const parts = splitPath(path)
  parts.pop()
  return parts.join('/')
}

export function basename(path) {
  const parts = splitPath(path)
  return parts.at(-1) ?? ''
}

export function extname(path) {
  const name = basename(path)
  const dot = name.lastIndexOf('.')
  if (dot <= 0) return ''
  return name.slice(dot + 1).toLowerCase()
}

// Ancestors of a file path, nearest first, ending with the workspace root.
export function ancestors(path) {
  const parts = splitPath(path)
  parts.pop()
  const out = []
  while (parts.length) {
    out.push(parts.join('/'))
    parts.pop()
  }
  out.push('')
  return out
}

export function isParentPath(parent, child) {
  const p = normalizePath(parent)
  const c = normalizePath(child)
  return !p || c === p || c.startsWith(`${p}/`)
}

export function relativeTo(root, path) {
  const r = normalizePath(root)
  const p = normalizePath(path)
  if (!r) return p
  return p === r ? '' : p.startsWith(`${r}/`) ? p.slice(r.length + 1) : p
}

export function uniqueName(existing, preferred) {
  const taken = new Set(existing)
  if (!taken.has(preferred)) return preferred
  const dot = preferred.lastIndexOf('.')
  const stem = dot > 0 ? preferred.slice(0, dot) : preferred
  const ext = dot > 0 ? preferred.slice(dot) : ''
  let index = 2
  while (taken.has(`${stem} ${index}${ext}`)) index += 1
  return `${stem} ${index}${ext}`
}
