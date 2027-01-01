// Structural comparison of URL strings. This never fetches anything: CTA
// buylinks are audited by diffing the parameters, so the comparison has to
// survive duplicate keys, empty flags, encoding differences and case-only
// changes, and has to say when only the order moved.
//
// Two to four URLs are compared against a reference column. compareUrls() is
// kept as a two-column adapter so its long-standing result shape stays stable.

import { buildUrl, parseUrl } from './urlparts.js'

export const SAME = 'same'
export const CHANGED = 'changed'
export const CASE = 'case'
export const ORDER = 'order'
// Two-column vocabulary, kept for the compareUrls adapter and its callers.
export const ONLY_A = 'only-a'
export const ONLY_B = 'only-b'
// N-column vocabulary: the key exists in the reference only, or never in it.
export const ONLY_REF = 'only-ref'
export const NOT_IN_REF = 'not-in-ref'
export const MISSING = 'missing'

export const URL_COMPARE_DEFAULTS = {
  ignoreOrder: true,
  sortParams: true,
  ignoreCase: false,
  decode: true,
  ignoreParams: '',
}

export const MAX_URL_COLUMNS = 4

// Highlights the smallest differing stretch on each side, character by
// character, so plans_cart_21478916 vs plans_cart_21478915 marks the single
// digit and not the whole parameter.
export function highlightDiff(leftText, rightText, { ignoreCase = false } = {}) {
  const left = String(leftText ?? '')
  const right = String(rightText ?? '')
  const same = (indexLeft, indexRight) =>
    ignoreCase
      ? left[indexLeft].toLowerCase() === right[indexRight].toLowerCase()
      : left[indexLeft] === right[indexRight]

  let start = 0
  const maxStart = Math.min(left.length, right.length)
  while (start < maxStart && same(start, start)) start += 1

  let endLeft = left.length - 1
  let endRight = right.length - 1
  while (endLeft >= start && endRight >= start && same(endLeft, endRight)) {
    endLeft -= 1
    endRight -= 1
  }

  const segment = (text, from, to) => {
    if (to < from) return [{ text, changed: false }]
    const spans = []
    if (from > 0) spans.push({ text: text.slice(0, from), changed: false })
    if (to + 1 > from) spans.push({ text: text.slice(from, to + 1), changed: true })
    if (to + 1 < text.length) spans.push({ text: text.slice(to + 1), changed: false })
    return spans
  }

  return { a: segment(left, start, endLeft), b: segment(right, start, endRight) }
}

function textStatus(leftText, rightText, { ignoreCase = false } = {}) {
  const left = leftText ?? ''
  const right = rightText ?? ''
  if (left === right) return SAME
  if (left.toLowerCase() === right.toLowerCase()) return ignoreCase ? SAME : CASE
  return CHANGED
}

function parseIgnorePatterns(input) {
  return String(input ?? '')
    .split(/[,\s]+/)
    .filter(Boolean)
    .map((pattern) => {
      const source = pattern
        .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
        .replace(/\*/g, '.*')
      return new RegExp(`^${source}$`, 'i')
    })
}

function keyOf(param, options) {
  return options.decode ? param.key : param.rawKey
}

function valueOf(param, options) {
  const value = options.decode ? param.value : param.rawValue
  return value == null ? null : value
}

function entryFor(param, status, options, counterpart) {
  const text = valueOf(param, options)
  let spans = null
  if (counterpart) {
    // param is the first argument, so its own side of the diff is always "a".
    spans = highlightDiff(valueOf(param, options) ?? '', valueOf(counterpart, options) ?? '', {
      ignoreCase: options.ignoreCase,
    }).a
  }
  return {
    status,
    text,
    raw: param.raw,
    rawValue: param.rawValue,
    flag: !param.hasEquals,
    spans,
  }
}

function sameSequence(left, right) {
  return left.length === right.length && left.every((value, index) => value === right[index])
}

function sameMultiset(left, right) {
  if (left.length !== right.length) return false
  const a = [...left].sort()
  const b = [...right].sort()
  return a.every((value, index) => value === b[index])
}

function groupParams(params, options, matcher) {
  const groups = new Map()
  const kept = []
  let ignored = 0
  params.forEach((param) => {
    if (matcher.length && matcher.some((pattern) => pattern.test(keyOf(param, options)))) {
      ignored += 1
      return
    }
    kept.push(param)
    const matchKey = options.ignoreCase ? keyOf(param, options).toLowerCase() : keyOf(param, options)
    let group = groups.get(matchKey)
    if (!group) {
      group = { key: keyOf(param, options), matchKey, params: [] }
      groups.set(matchKey, group)
    }
    group.params.push(param)
  })
  return { groups, kept, ignored }
}

function compareValues(referenceParams, params, options) {
  const values = []
  let anyChanged = false
  let anyCase = false
  const pairs = Math.min(referenceParams.length, params.length)
  for (let index = 0; index < params.length; index += 1) {
    if (index < pairs) {
      const status = textStatus(
        valueOf(params[index], options),
        valueOf(referenceParams[index], options),
        options,
      )
      const moved =
        !options.ignoreOrder &&
        params.length === 1 &&
        referenceParams.length === 1 &&
        params[0].index !== referenceParams[0].index
      const resolved = moved ? CHANGED : status
      if (resolved === CHANGED) anyChanged = true
      if (resolved === CASE) anyCase = true
      values.push(entryFor(params[index], resolved, options, referenceParams[index]))
    } else {
      // More duplicates than the reference has: nothing to compare it with.
      anyChanged = true
      values.push(entryFor(params[index], CHANGED, options, null))
    }
  }
  if (params.length < referenceParams.length) anyChanged = true
  return { values, anyChanged, anyCase }
}

function compareParamSets(sets, referenceIndex, options) {
  const matcher = parseIgnorePatterns(options.ignoreParams)
  const prepared = sets.map((params) => groupParams(params, options, matcher))
  const refIndex = Math.min(Math.max(0, referenceIndex), Math.max(0, prepared.length - 1))

  // Union of keys, reference first so its spelling wins and its order leads.
  const order = []
  const seen = new Set()
  const addKey = (matchKey) => {
    if (seen.has(matchKey)) return
    seen.add(matchKey)
    order.push(matchKey)
  }
  prepared.forEach((set, index) => {
    if (index !== refIndex) return
    for (const group of set.groups.values()) addKey(group.matchKey)
  })
  prepared.forEach((set, index) => {
    if (index === refIndex) return
    for (const group of set.groups.values()) addKey(group.matchKey)
  })

  const remaining = prepared.map((set) => new Map(set.groups))
  const rows = []
  let rowOrder = 0

  for (const matchKey of order) {
    const groups = []
    const keyCase = []
    let foundAny = false

    for (let index = 0; index < remaining.length; index += 1) {
      const pool = remaining[index]
      let group = pool.get(matchKey) ?? null
      let caseOnlyKey = false
      if (!group) {
        // "UTM_Source" in one URL and "utm_source" in another are one row.
        for (const candidate of pool.values()) {
          if (candidate.matchKey.toLowerCase() === matchKey.toLowerCase()) {
            group = candidate
            caseOnlyKey = true
            break
          }
        }
      }
      if (group) {
        pool.delete(group.matchKey)
        foundAny = true
      }
      groups.push(group)
      keyCase.push(caseOnlyKey)
    }
    if (!foundAny) continue

    const refGroup = groups[refIndex]
    const refParams = refGroup?.params ?? []
    const cells = groups.map((group) => {
      const params = group?.params ?? []
      if (group === refGroup) return params.map((param) => entryFor(param, SAME, options, null))
      return compareValues(refParams, params, options).values
    })

    const present = groups.map((group) => Boolean(group))
    const referencePresent = present[refIndex]
    const refSequence = refParams.map((param) => valueOf(param, options) ?? '')
    const rowOrderByColumn = groups.map((group, index) => {
      if (index === refIndex) return false
      const sequence = (group?.params ?? []).map((param) => valueOf(param, options) ?? '')
      return (
        refSequence.length > 1 &&
        sequence.length === refSequence.length &&
        !sameSequence(refSequence, sequence) &&
        sameMultiset(refSequence, sequence)
      )
    })
    const reorderedSomewhere = rowOrderByColumn.some(Boolean)

    let anyChanged = false
    let anyCase = keyCase.some(Boolean)
    for (let index = 0; index < cells.length; index += 1) {
      if (index === refIndex) continue
      if (present[index] !== referencePresent) {
        anyChanged = true
        continue
      }
      // A column that only reordered the same values is not a change.
      if (rowOrderByColumn[index]) {
        for (const value of cells[index]) {
          value.status = ORDER
          value.spans = null
        }
        continue
      }
      for (const value of cells[index]) {
        if (value.status === CHANGED) anyChanged = true
        if (value.status === CASE) anyCase = true
      }
    }
    if (!referencePresent) anyChanged = true

    let status = SAME
    if (referencePresent && present.filter(Boolean).length === 1) status = ONLY_REF
    else if (!referencePresent) status = NOT_IN_REF
    else if (anyChanged) status = CHANGED
    else if (anyCase) status = CASE
    else if (reorderedSomewhere) status = ORDER

    if (status === ORDER) {
      for (const values of cells) {
        for (const value of values) {
          if (value.status === SAME) value.status = ORDER
          value.spans = null
        }
      }
    }

    const counts = groups.map((group) => group?.params.length ?? 0)
    const distinct = new Set(
      cells.map((values) => values.map((value) => value.rawValue ?? '').join('\u0000')),
    ).size

    rows.push({
      key: refGroup?.key ?? groups.find(Boolean)?.key ?? matchKey,
      matchKey,
      status,
      keyCase: keyCase.some(Boolean),
      duplicate: counts.some((count) => count > 1),
      counts,
      countsByColumn: counts,
      present,
      cells,
      distinct: distinct > 1 ? distinct : 1,
      firstIndex: Math.min(
        ...groups.map((group) => group?.params[0]?.index ?? Number.MAX_SAFE_INTEGER),
      ),
      order: (rowOrder += 1),
    })
  }

  const sequences = prepared.map((set) => {
    const sequence = set.kept.map(
      (param) => `${keyOf(param, options)}=${valueOf(param, options) ?? ''}`,
    )
    return sequence
  })
  const referenceSequence = sequences[refIndex] ?? []
  const orderByColumn = sequences.map((sequence, index) => {
    if (index === refIndex || !options.ignoreOrder) return false
    return (
      referenceSequence.length > 1 &&
      !sameSequence(referenceSequence, sequence) &&
      sameMultiset(referenceSequence, sequence)
    )
  })
  const orderOnly = orderByColumn.some(Boolean)

  // A reordered query is labelled instead of counting as N changes.
  if (options.ignoreOrder) {
    for (const row of rows) {
      if (row.status !== SAME) continue
      const rowOrderByColumn = row.cells.map((values, index) => {
        if (index === refIndex) return false
        const left = row.cells[refIndex].map((value) => value.text ?? '')
        const right = values.map((value) => value.text ?? '')
        return left.length > 1 && !sameSequence(left, right) && sameMultiset(left, right)
      })
      if (!orderOnly && !rowOrderByColumn.some(Boolean)) continue
      row.status = ORDER
      row.cells.forEach((values, index) => {
        if (index === refIndex && !orderOnly) return
        for (const value of values) {
          if (value.status === SAME) value.status = ORDER
          value.spans = null
        }
      })
    }
  }

  if (options.sortParams) {
    rows.sort(
      (leftRow, rightRow) => leftRow.key.localeCompare(rightRow.key) || leftRow.firstIndex - rightRow.firstIndex,
    )
  } else {
    rows.sort((leftRow, rightRow) => leftRow.firstIndex - rightRow.firstIndex)
  }

  return {
    rows,
    ignored: prepared.reduce((total, set) => total + set.ignored, 0),
    orderOnly,
    orderByColumn,
  }
}

function summariseRows(rows) {
  const summary = {
    total: rows.length,
    same: 0,
    changed: 0,
    case: 0,
    onlyReference: 0,
    notInReference: 0,
    order: 0,
    duplicates: 0,
  }
  for (const row of rows) {
    if (row.status === SAME) summary.same += 1
    else if (row.status === CHANGED) summary.changed += 1
    else if (row.status === CASE) summary.case += 1
    else if (row.status === ONLY_REF) summary.onlyReference += 1
    else if (row.status === NOT_IN_REF) summary.notInReference += 1
    else if (row.status === ORDER) summary.order += 1
    if (row.duplicate) summary.duplicates += 1
  }
  return summary
}

const COMPONENTS = [
  { id: 'scheme', label: 'Scheme', specInsensitive: true },
  { id: 'userinfo', label: 'User info' },
  { id: 'host', label: 'Host', specInsensitive: true },
  { id: 'port', label: 'Port' },
  { id: 'path', label: 'Path' },
  { id: 'fragment', label: 'Fragment' },
]

function compareComponents(parsed, referenceIndex, options) {
  const reference = parsed[referenceIndex] ?? parsed[0]
  return COMPONENTS.map((component) => {
    const refValue = reference?.[component.id] ?? ''
    const ignoreCase = options.ignoreCase || Boolean(component.specInsensitive)
    const values = parsed.map((entry) => entry?.[component.id] ?? '')
    const statuses = values.map((value, index) => {
      if (index === referenceIndex) return SAME
      return textStatus(value, refValue, { ignoreCase })
    })
    const status = statuses.some((entry) => entry === CHANGED)
      ? CHANGED
      : statuses.some((entry) => entry === CASE)
        ? CASE
        : SAME
    return {
      ...component,
      values,
      statuses,
      status,
      spans:
        status === SAME
          ? null
          : values.map((value, index) =>
              index === referenceIndex ? null : highlightDiff(value, refValue, { ignoreCase }).a,
            ),
    }
  })
}

function changedSegments(rows, columnIndex, referenceIndex) {
  const segments = []
  for (const row of rows) {
    if (row.status === SAME || row.status === ORDER) continue
    if (columnIndex !== referenceIndex) {
      // Only this column's own differences, not every row the table changed.
      const differs =
        row.present[columnIndex] !== row.present[referenceIndex] ||
        (row.cells[columnIndex] ?? []).some(
          (value) => value.status !== SAME && value.status !== ORDER,
        )
      if (!differs) continue
    }
    for (const value of row.cells[columnIndex] ?? []) {
      if (value.raw != null) segments.push(value.raw)
    }
  }
  return segments.join('&')
}

function clampReference(referenceIndex, length) {
  if (!length) return 0
  return Math.min(Math.max(0, Number(referenceIndex) || 0), length - 1)
}

export function compareUrlList(texts, referenceIndex = 0, options = {}) {
  const opts = { ...URL_COMPARE_DEFAULTS, ...options }
  const list = (Array.isArray(texts) ? texts : [texts]).map((entry) =>
    typeof entry === 'string' ? entry : (entry?.text ?? ''),
  )
  const parsed = list.map(parseUrl)
  const ref = clampReference(referenceIndex, parsed.length)
  const params = compareParamSets(parsed.map((entry) => entry.params), ref, opts)
  const fragment = compareParamSets(parsed.map((entry) => entry.fragmentParams), ref, opts)

  return {
    options: opts,
    referenceIndex: ref,
    parsed,
    empty: parsed.every((entry) => !entry.text),
    components: compareComponents(parsed, ref, opts),
    rows: params.rows,
    fragmentRows: fragment.rows,
    ignored: params.ignored + fragment.ignored,
    orderOnly: params.orderOnly,
    orderByColumn: params.orderByColumn,
    summary: summariseRows(params.rows),
    fragmentSummary: summariseRows(fragment.rows),
    canonical: parsed.map((entry) => buildUrl(entry, { sort: opts.sortParams })),
    changedQuery: parsed.map((_, index) => changedSegments(params.rows, index, ref)),
  }
}

// Two-column adapter: same result shape compareUrls() has always returned.
export function compareUrls(aText, bText, options = {}) {
  const result = compareUrlList([aText, bText], 0, options)
  const translate = (status) =>
    status === ONLY_REF ? ONLY_A : status === NOT_IN_REF ? ONLY_B : status

  const toLegacyRow = (row) => {
    const status = translate(row.status)
    // The reference column used to carry its own highlight against column B.
    const aValues = row.cells[0].map((value, index) => {
      const other = row.cells[1]?.[index]
      if (!other || status === ORDER) return { ...value, spans: null }
      return {
        ...value,
        spans: highlightDiff(value.text ?? '', other.text ?? '', {
          ignoreCase: result.options.ignoreCase,
        }).a,
      }
    })
    return {
      ...row,
      status,
      statusAll: row.status,
      aValues,
      bValues: row.cells[1],
      aCount: row.counts[0],
      bCount: row.counts[1],
    }
  }

  const rows = result.rows.map(toLegacyRow)
  const fragmentRows = result.fragmentRows.map(toLegacyRow)
  const components = result.components.map((component) => ({
    ...component,
    a: component.values[0],
    b: component.values[1],
    spans: { a: component.spans?.[0] ?? null, b: component.spans?.[1] ?? null },
  }))
  const summary = {
    total: result.summary.total,
    same: result.summary.same,
    changed: result.summary.changed,
    case: result.summary.case,
    onlyA: result.summary.onlyReference,
    onlyB: result.summary.notInReference,
    order: result.summary.order,
    duplicates: result.summary.duplicates,
  }

  return {
    options: result.options,
    a: result.parsed[0],
    b: result.parsed[1],
    empty: result.empty,
    components,
    rows,
    fragmentRows,
    ignored: result.ignored,
    summary,
    fragmentSummary: {
      total: result.fragmentSummary.total,
      same: result.fragmentSummary.same,
      changed: result.fragmentSummary.changed,
      case: result.fragmentSummary.case,
      onlyA: result.fragmentSummary.onlyReference,
      onlyB: result.fragmentSummary.notInReference,
      order: result.fragmentSummary.order,
      duplicates: result.fragmentSummary.duplicates,
    },
    canonical: { a: result.canonical[0], b: result.canonical[1] },
    changedQuery: { a: result.changedQuery[0], b: result.changedQuery[1] },
  }
}

// Compare tabs stored before multi-column support saved `a` and `b`.
export function normaliseUrlRecord(record) {
  if (!record || record.kind !== 'urls') return record
  if (Array.isArray(record.urls) && record.urls.length) {
    return {
      ...record,
      referenceIndex: clampReference(record.referenceIndex, record.urls.length),
    }
  }
  return {
    ...record,
    urls: [
      { id: 'url-1', text: record.a ?? '' },
      { id: 'url-2', text: record.b ?? '' },
    ],
    referenceIndex: 0,
  }
}
