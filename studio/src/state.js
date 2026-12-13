function isRecord(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

/**
 * The editor always derives F from C and M, so an explicit designWidth is
 * dropped. normalizeConfig only accepts one that already equals C + 2M.
 */
export function prepare(raw) {
  const next = JSON.parse(JSON.stringify(raw ?? {}))
  next.source = isRecord(next.source) ? next.source : {}
  next.options = {
    includeGrid: true,
    includeFlex: true,
    includeScrollbarGutter: true,
    ...(isRecord(next.options) ? next.options : {}),
  }
  next.namespaces = {
    design: 'design',
    layout: 'layout',
    grid: 'grid',
    flex: 'flex',
    ...(isRecord(next.namespaces) ? next.namespaces : {}),
  }
  next.breakpoints = (Array.isArray(next.breakpoints) ? next.breakpoints : []).map((row) => {
    const copy = isRecord(row) ? { ...row } : {}
    delete copy.designWidth
    return copy
  })
  return next
}

export function reducer(state, action) {
  switch (action.type) {
    case 'source':
      return { ...state, source: { ...state.source, [action.field]: action.value } }
    case 'convention':
      return { ...state, [action.field]: action.value }
    case 'namespace':
      return { ...state, namespaces: { ...state.namespaces, [action.field]: action.value } }
    case 'option':
      return { ...state, options: { ...state.options, [action.field]: action.value } }
    case 'row':
      return {
        ...state,
        breakpoints: state.breakpoints.map((row, index) =>
          index === action.index ? { ...row, [action.field]: action.value } : row,
        ),
      }
    case 'add':
      return { ...state, breakpoints: [...state.breakpoints, action.row] }
    case 'remove':
      return {
        ...state,
        breakpoints: state.breakpoints.filter((_, index) => index !== action.index),
      }
    case 'move': {
      const target = action.index + action.delta
      if (target < 0 || target >= state.breakpoints.length) return state
      const breakpoints = [...state.breakpoints]
      const [row] = breakpoints.splice(action.index, 1)
      breakpoints.splice(target, 0, row)
      return { ...state, breakpoints }
    }
    case 'reset':
      return prepare(action.config)
    default:
      return state
  }
}

/**
 * Group validation messages by row and by global field so inputs can show the
 * message that belongs to them instead of one undifferentiated list.
 */
export function mapIssues(errors) {
  const byRow = {}
  const global = {}

  for (const message of errors) {
    const field = /^breakpoints\[(\d+)\]\.([A-Za-z0-9_]+)/.exec(message)
    if (field) {
      const index = Number(field[1])
      byRow[index] = byRow[index] || { fields: {} }
      byRow[index].fields[field[2]] = message
      continue
    }

    const row = /^breakpoints\[(\d+)\]/.exec(message)
    if (row) {
      const index = Number(row[1])
      byRow[index] = byRow[index] || { fields: {} }
      byRow[index].row = message
      continue
    }

    const named = /^(prefix|scrollbar|source\.version)\b/.exec(message)
    if (named) global[named[1]] = message

    const namespace = /^namespaces\.([A-Za-z]+)\b/.exec(message)
    if (namespace) global[`namespaces.${namespace[1]}`] = message
  }

  return { byRow, global }
}

export function nextBreakpointName(rows) {
  const used = new Set(rows.map((row) => String(row.name)))
  let n = rows.length + 1
  while (used.has(`bp${n}`)) n += 1
  return `bp${n}`
}

export function sourceLine(source) {
  const version = source.version == null || source.version === '' ? '' : `v${source.version}`
  return [source.title, source.url, version].filter(Boolean).join(' · ') || 'Generated config'
}
