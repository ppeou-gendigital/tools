// Pure helpers for find-in-files. The scanning itself lives in the platform
// layer because it needs directory handles; matching stays testable here.

import { matchGlob, shouldIgnore } from './globs.js'
import { basename } from './paths.js'

export function buildSearchRegex(query, { regex = false, caseSensitive = false, wholeWord = false } = {}) {
  if (!query) throw new Error('Enter something to find')
  let source = regex ? query : query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  if (wholeWord) source = `\\b(?:${source})\\b`
  return new RegExp(source, caseSensitive ? 'g' : 'gi')
}

export function findMatches(text, regex, { maxMatches = 500 } = {}) {
  const matches = []
  const pattern = new RegExp(regex.source, regex.flags.includes('g') ? regex.flags : `${regex.flags}g`)
  let line = 1
  let lineStart = 0
  let index = 0
  pattern.lastIndex = 0
  let match
  while ((match = pattern.exec(text)) !== null) {
    if (match[0] === '') {
      pattern.lastIndex += 1
      continue
    }
    while (index < match.index) {
      if (text.charCodeAt(index) === 10) {
        line += 1
        lineStart = index + 1
      }
      index += 1
    }
    const column = match.index - lineStart + 1
    const lineEnd = text.indexOf('\n', match.index)
    const preview = text.slice(lineStart, lineEnd === -1 ? text.length : lineEnd)
    matches.push({
      line,
      column,
      from: match.index,
      to: match.index + match[0].length,
      preview,
    })
    if (matches.length >= maxMatches) break
  }
  return matches
}

export function fileIncluded(path, include, exclude = []) {
  const matches = (pattern) =>
    pattern.includes('/')
      ? matchGlob(path, pattern)
      : matchGlob(path, pattern) || matchGlob(basename(path), pattern)

  if (exclude.length && exclude.some(matches)) return false
  if (!include.length) return true
  return include.some(matches)
}

export function parseGlobList(value) {
  return String(value ?? '')
    .split(/[,\n]/)
    .map((entry) => entry.trim())
    .filter(Boolean)
}

export function pathIgnored(path, prefs) {
  return shouldIgnore(path, prefs.ignores ?? undefined, { hidden: prefs.showHidden !== false })
}
