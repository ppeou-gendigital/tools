// Aligns 2–4 text sources by line against one reference source. Every source is
// diffed against the reference, then insertions at the same gap are packed into
// shared rows so the columns stay aligned.

import { diffArrays } from 'diff'

export const MAX_COMPARE_SOURCES = 4
export const MAX_COMPARE_LINES = 10000
export const MAX_COMPARE_BYTES = 2 * 1024 * 1024

export function normalizeLine(text, { ignoreWhitespace = false, ignoreCase = false } = {}) {
  let value = String(text ?? '')
  if (ignoreWhitespace) value = value.replace(/\s+/g, '')
  if (ignoreCase) value = value.toLowerCase()
  return value
}

export function splitLines(text) {
  const normalized = String(text ?? '').replace(/\r\n?/g, '\n')
  if (normalized === '') return []
  const parts = normalized.split('\n')
  if (parts.at(-1) === '') parts.pop()
  return parts.map((line, index) => ({ text: line, number: index + 1 }))
}

function keyed(lines, options) {
  return lines.map((line) => ({ ...line, key: normalizeLine(line.text, options) }))
}

function alignDocument(base, document, options) {
  const assigned = new Array(base.length).fill(null)
  const inserted = new Map()
  const baseLines = keyed(base, options)
  const docLines = keyed(document, options)
  const parts = diffArrays(baseLines, docLines, {
    comparator: (a, b) => a.key === b.key,
  })

  let baseIndex = 0
  let index = 0
  while (index < parts.length) {
    const part = parts[index]
    if (!part.added && !part.removed) {
      for (const line of part.value) {
        assigned[baseIndex] = line
        baseIndex += 1
      }
      index += 1
      continue
    }

    const removed = []
    const added = []
    while (index < parts.length && (parts[index].added || parts[index].removed)) {
      if (parts[index].removed) removed.push(...parts[index].value)
      else added.push(...parts[index].value)
      index += 1
    }

    const paired = Math.min(removed.length, added.length)
    for (let offset = 0; offset < paired; offset += 1) {
      assigned[baseIndex] = added[offset]
      baseIndex += 1
    }
    baseIndex += removed.length - paired

    const extras = added.slice(paired)
    if (extras.length) {
      const gap = baseIndex
      inserted.set(gap, [...(inserted.get(gap) ?? []), ...extras])
    }
  }

  return { assigned, inserted }
}

function cell(line, { missing = false, changed = false } = {}) {
  if (!line) return { text: '', number: null, missing: true, changed }
  return { text: line.text, number: line.number, missing, changed }
}

export function buildMultiDiff({
  sources,
  referenceIndex = 0,
  ignoreWhitespace = false,
  ignoreCase = false,
}) {
  if (!Array.isArray(sources) || sources.length < 2) {
    throw new Error('A comparison needs at least two sources')
  }
  if (sources.length > MAX_COMPARE_SOURCES) {
    throw new Error(`A comparison supports up to ${MAX_COMPARE_SOURCES} sources`)
  }

  const reference = Math.min(Math.max(0, Number(referenceIndex) || 0), sources.length - 1)
  const options = { ignoreWhitespace, ignoreCase }
  const lines = sources.map((source) => splitLines(source.text))
  const base = lines[reference]
  const baseKeys = keyed(base, options)
  const alignments = lines.map((docLines, index) =>
    index === reference ? null : alignDocument(base, docLines, options),
  )

  const rows = []
  for (let gap = 0; gap <= base.length; gap += 1) {
    const inserts = lines.map((_, index) =>
      index === reference ? [] : alignments[index].inserted.get(gap) ?? [],
    )
    const maxInserted = Math.max(0, ...inserts.map((entry) => entry.length))
    for (let offset = 0; offset < maxInserted; offset += 1) {
      rows.push({
        kind: 'insert',
        changed: true,
        cells: lines.map((_, index) => {
          if (index === reference) return cell(null)
          const line = inserts[index][offset]
          return cell(line, { changed: true })
        }),
      })
    }

    if (gap === base.length) continue

    const baseCell = cell(base[gap])
    let changed = false
    const cells = lines.map((_, index) => {
      if (index === reference) return baseCell
      const line = alignments[index].assigned[gap]
      if (!line) {
        changed = true
        return cell(null, { changed: true })
      }
      const differs = line.key !== baseKeys[gap].key
      if (differs) changed = true
      return cell(line, { changed: differs })
    })
    rows.push({
      kind: changed ? 'change' : 'equal',
      changed,
      cells,
    })
  }

  const chunks = []
  let start = -1
  rows.forEach((row, index) => {
    if (row.changed && start < 0) start = index
    if (!row.changed && start >= 0) {
      chunks.push({ start, end: index - 1 })
      start = -1
    }
  })
  if (start >= 0) chunks.push({ start, end: rows.length - 1 })

  const panes = lines.map((_, index) => ({
    lines: rows.map((row) => row.cells[index]?.text ?? ''),
    numbers: rows.map((row) => row.cells[index]?.number ?? null),
    changed: rows.map((row) => row.changed),
    missing: rows.map((row) => Boolean(row.cells[index]?.missing)),
    text: rows.map((row) => row.cells[index]?.text ?? '').join('\n'),
  }))

  return {
    rows,
    chunks,
    panes,
    referenceIndex: reference,
    changedRows: rows.filter((row) => row.changed).length,
    lineCounts: lines.map((entry) => entry.length),
  }
}
