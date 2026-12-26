// Workspace scans: find in files and the flat file list used by the palette.

import { decodeBytes, isBinary } from '../lib/encoding.js'
import { buildSearchRegex, fileIncluded, findMatches, parseGlobList } from '../lib/search.js'
import { readHandleBytes, walkFiles } from './fsa.js'

export async function listWorkspaceFiles(root, { ignores, signal, maxFiles = 3000 } = {}) {
  const files = []
  for await (const file of walkFiles(root, { ignores, signal, maxFiles })) {
    files.push({ path: file.path, name: file.name, handle: file.handle })
    if (files.length >= maxFiles) break
  }
  return files
}

export async function searchInWorkspace(root, options) {
  const {
    query,
    regex = false,
    caseSensitive = false,
    wholeWord = false,
    include = '',
    exclude = '',
    ignores,
    maxFileSize = 2 * 1024 * 1024,
    maxResults = 2000,
    signal,
    onProgress,
    onResult,
    yieldEvery = 8,
  } = options

  const pattern = buildSearchRegex(query, { regex, caseSensitive, wholeWord })
  const includeGlobs = parseGlobList(include)
  const excludeGlobs = parseGlobList(exclude)
  const results = []
  let filesScanned = 0
  let totalMatches = 0
  let batch = 0

  for await (const file of walkFiles(root, { ignores, signal, onProgress })) {
    if (signal?.aborted) break
    if (!fileIncluded(file.path, includeGlobs, excludeGlobs)) continue
    let info
    try {
      info = await readHandleBytes(file.handle)
    } catch {
      continue
    }
    if (info.bytes.length > maxFileSize) continue
    if (info.bytes.length === 0) continue
    const { text, encoding } = decodeBytes(info.bytes)
    if (isBinary(info.bytes) && !encoding.startsWith('utf-16')) continue

    let matches = []
    try {
      matches = findMatches(text, pattern, { maxMatches: 200 })
    } catch {
      continue
    }
    if (matches.length) {
      const entry = { path: file.path, name: file.name, handle: file.handle, matches }
      results.push(entry)
      totalMatches += matches.length
      onResult?.(entry, { totalMatches, filesScanned })
      if (totalMatches >= maxResults) break
    }

    filesScanned += 1
    batch += 1
    if (batch >= yieldEvery) {
      batch = 0
      // Reading handles is async, but matching is CPU-bound; let the UI paint.
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
  }

  return { results, filesScanned, totalMatches }
}
