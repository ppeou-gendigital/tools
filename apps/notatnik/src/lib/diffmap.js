// Whitespace/case-insensitive comparison for the merge view. The diff runs on a
// normalized copy of each document, then positions are mapped back into the
// original text, so accept/revert still edits the real document.

import { diff } from '@codemirror/merge'

function isSpace(char) {
  return char === ' ' || char === '\t' || char === '\n' || char === '\r' || char === '\f' || char === '\v'
}

export function normalizeForDiff(text, { ignoreWhitespace = false, ignoreCase = false } = {}) {
  let normalized = ''
  const map = []
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]
    if (ignoreWhitespace && isSpace(char)) continue
    let value = char
    if (ignoreCase) {
      const lower = char.toLowerCase()
      if (lower.length === 1) value = lower
    }
    normalized += value
    map.push(index)
  }
  map.push(text.length)
  return { text: normalized, map }
}

function at(map, position) {
  if (position <= 0) return 0
  if (position >= map.length) return map.at(-1)
  return map[position]
}

export function mapChanges(changes, mapA, mapB) {
  return changes.map((change) => ({
    fromA: at(mapA, change.fromA),
    toA: at(mapA, change.toA),
    fromB: at(mapB, change.fromB),
    toB: at(mapB, change.toB),
  }))
}

export function normalizedDiff(a, b, options = {}) {
  const left = normalizeForDiff(a, options)
  const right = normalizeForDiff(b, options)
  return mapChanges(diff(left.text, right.text), left.map, right.map)
}

export function createDiffOverride(options = {}) {
  const active = options.ignoreWhitespace || options.ignoreCase
  if (!active) return undefined
  return (a, b) => normalizedDiff(a, b, options)
}
