// File System Access wrapper. Everything that touches a real file goes through
// here so the rest of the app deals in bytes, text and handles only.
//
// Persisted handles are restored by IndexedDB; Chrome may downgrade their
// permission to "prompt" between sessions, which is why requestPermission is a
// separate, user-gesture-bound call.

import { joinPath, splitPath } from '../lib/paths.js'
import { shouldIgnore } from '../lib/globs.js'

export function fsaSupported() {
  return typeof globalThis.showOpenFilePicker === 'function' && typeof globalThis.showDirectoryPicker === 'function'
}

const TEXT_TYPES = [
  {
    description: 'Text and code',
    accept: {
      'text/*': [
        '.txt', '.md', '.markdown', '.json', '.jsonc', '.json5', '.js', '.mjs', '.cjs',
        '.jsx', '.ts', '.tsx', '.css', '.scss', '.less', '.html', '.htm', '.xml', '.svg',
        '.yml', '.yaml', '.toml', '.ini', '.conf', '.env', '.csv', '.sql', '.sh', '.bash',
        '.py', '.rb', '.go', '.rs', '.java', '.c', '.h', '.cpp', '.hpp', '.php', '.vue',
        '.svelte', '.astro', '.graphql', '.gql', '.dockerfile', '.prettierrc', '.editorconfig',
      ],
    },
  },
]

export async function pickOpenFiles() {
  return globalThis.showOpenFilePicker({ multiple: true, types: TEXT_TYPES })
}

export async function pickWorkspaceDirectory() {
  return globalThis.showDirectoryPicker({ mode: 'readwrite' })
}

export async function pickSaveFile(suggestedName = 'untitled.txt') {
  return globalThis.showSaveFilePicker({ suggestedName, types: TEXT_TYPES })
}

export async function readHandleBytes(handle) {
  const file = await handle.getFile()
  const bytes = new Uint8Array(await file.arrayBuffer())
  return { bytes, file }
}

export async function writeHandleBytes(handle, bytes) {
  const writable = await handle.createWritable()
  try {
    await writable.write(bytes)
  } finally {
    await writable.close()
  }
}

export async function permissionFor(handle, mode = 'readwrite') {
  if (!handle?.queryPermission) return 'granted'
  try {
    return await handle.queryPermission({ mode })
  } catch {
    return 'denied'
  }
}

export async function ensurePermission(handle, mode = 'readwrite') {
  if (!handle?.queryPermission) return true
  const current = await permissionFor(handle, mode)
  if (current === 'granted') return true
  try {
    const next = await handle.requestPermission({ mode })
    return next === 'granted'
  } catch {
    return false
  }
}

export async function listDirectory(dirHandle, { ignores, hidden = true, path = '' } = {}) {
  const entries = []
  for await (const [name, handle] of dirHandle.entries()) {
    const childPath = joinPath(path, name)
    if (!hidden && name.startsWith('.')) continue
    if (ignores?.length && shouldIgnore(childPath, ignores, { hidden })) continue
    entries.push({ name, kind: handle.kind, handle, path: childPath })
  }
  entries.sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === 'directory' ? -1 : 1
    return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })
  })
  return entries
}

export async function getHandleByPath(root, path) {
  const parts = splitPath(path)
  if (!parts.length) return root
  let directory = root
  for (let i = 0; i < parts.length; i += 1) {
    const name = parts[i]
    const last = i === parts.length - 1
    try {
      directory = last ? await directory.getFileHandle(name) : await directory.getDirectoryHandle(name)
    } catch {
      try {
        directory = await directory.getDirectoryHandle(name)
      } catch {
        return null
      }
    }
  }
  return directory
}

export async function readTextAtPath(root, path) {
  const handle = await getHandleByPath(root, path)
  if (!handle || handle.kind !== 'file') return null
  const { bytes } = await readHandleBytes(handle)
  return new TextDecoder().decode(bytes)
}

export async function createFileAtPath(root, path, text = '') {
  const parts = splitPath(path)
  const name = parts.pop()
  const parent = parts.length ? await ensureDirectory(root, parts.join('/')) : root
  const existing = await parent.getFileHandle(name).catch(() => null)
  if (existing) throw new Error(`${name} already exists`)
  const handle = await parent.getFileHandle(name, { create: true })
  await writeHandleBytes(handle, new TextEncoder().encode(text))
  return handle
}

export async function ensureDirectory(root, path) {
  let directory = root
  for (const part of splitPath(path)) {
    directory = await directory.getDirectoryHandle(part, { create: true })
  }
  return directory
}

async function parentDirectory(root, path) {
  const parts = splitPath(path)
  parts.pop()
  let directory = root
  for (const part of parts) directory = await directory.getDirectoryHandle(part)
  return directory
}

export async function deleteAtPath(root, path) {
  const parts = splitPath(path)
  const name = parts.pop()
  const parent = await parentDirectory(root, path)
  await parent.removeEntry(name, { recursive: true })
}

export async function renameAtPath(root, path, newName) {
  const parts = splitPath(path)
  const name = parts.pop()
  const parent = await parentDirectory(root, path)
  const handle = await getHandleByPath(root, path)
  if (!handle) throw new Error('That file no longer exists')
  if (handle.kind === 'file') {
    const clash = await parent.getFileHandle(newName).catch(() => null)
    if (clash) throw new Error(`${newName} already exists`)
  } else {
    const clash = await parent.getDirectoryHandle(newName).catch(() => null)
    if (clash) throw new Error(`${newName} already exists`)
  }
  if (typeof handle.move === 'function') {
    await handle.move(newName)
    return handle
  }
  if (handle.kind === 'file') {
    const { bytes } = await readHandleBytes(handle)
    const next = await parent.getFileHandle(newName, { create: true })
    await writeHandleBytes(next, bytes)
    await parent.removeEntry(name)
    return next
  }
  throw new Error('This Chrome build cannot rename folders; create a new folder and move the files')
}

export async function* walkFiles(root, options = {}) {
  const {
    ignores,
    hidden = true,
    signal,
    onProgress,
    maxFiles = 10000,
    maxDepth = 20,
  } = options
  let count = 0
  let stopped = false

  async function* visit(dirHandle, path, depth) {
    if (stopped || depth > maxDepth) return
    let entries
    try {
      entries = await listDirectory(dirHandle, { ignores, hidden, path })
    } catch {
      return
    }
    for (const entry of entries) {
      if (stopped) return
      if (signal?.aborted) {
        stopped = true
        return
      }
      if (entry.kind === 'directory') {
        yield* visit(entry.handle, entry.path, depth + 1)
      } else {
        count += 1
        onProgress?.({ path: entry.path, count })
        yield { path: entry.path, name: entry.name, handle: entry.handle }
        if (count >= maxFiles) {
          stopped = true
          return
        }
      }
    }
  }

  yield* visit(root, '', 0)
}

export async function handleFromDataTransferItem(item) {
  if (typeof item.getAsFileSystemHandle !== 'function') return null
  try {
    return await item.getAsFileSystemHandle()
  } catch {
    return null
  }
}

export function downloadBytes(name, bytes, mime = 'text/plain') {
  const blob = new Blob([bytes], { type: `${mime};charset=utf-8` })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = name || 'untitled.txt'
  anchor.rel = 'noopener'
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(url), 30_000)
}

export function downloadText(name, text, mime = 'text/plain') {
  downloadBytes(name, new TextEncoder().encode(text), mime)
}

export function mimeForName(name) {
  const lower = String(name).toLowerCase()
  if (lower.endsWith('.json')) return 'application/json'
  if (lower.endsWith('.html') || lower.endsWith('.htm')) return 'text/html'
  if (lower.endsWith('.css')) return 'text/css'
  if (lower.endsWith('.js') || lower.endsWith('.mjs')) return 'text/javascript'
  if (lower.endsWith('.xml') || lower.endsWith('.svg')) return 'application/xml'
  if (lower.endsWith('.md')) return 'text/markdown'
  return 'text/plain'
}
