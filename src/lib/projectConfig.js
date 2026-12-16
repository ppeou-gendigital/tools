// Pure helpers for the Settings → Projects editor. The form is the effective
// config (defaults merged in); the server diffs it back into projects.json, so
// nothing here needs to know the override format.

export const MARKER_KINDS = [
  { value: 'dir', label: 'Folder' },
  { value: 'file', label: 'File' },
  { value: 'glob', label: 'Pattern' },
  { value: 'any', label: 'File or folder' },
]

export const STRENGTHS = [
  { value: 'strong', label: 'Starts a project' },
  { value: 'weak', label: 'Context only' },
]

export const DETECT_KINDS = [
  { value: 'binary', label: 'Command on PATH' },
  { value: 'bundle', label: 'macOS app bundle' },
  { value: 'always', label: 'Always available' },
  { value: 'openchamber', label: 'OpenChamber server' },
]

export const HANDLERS = [
  { value: 'spawn', label: 'Run a command' },
  { value: 'openchamber', label: 'OpenChamber session' },
]

export const COLORS = [
  'orange',
  'blue',
  'green',
  'red',
  'yellow',
  'teal',
  'cyan',
  'grape',
  'violet',
  'indigo',
  'pink',
  'gray',
]

export const APP_ICONS = [
  'app',
  'vscode',
  'cursor',
  'vscodium',
  'braces',
  'robot',
  'dashboard',
  'terminal',
  'folder',
  'apple',
]

function text(value) {
  return typeof value === 'string' ? value.trim() : ''
}

export function markerNames(marker) {
  if (Array.isArray(marker?.names)) return marker.names.filter(Boolean)
  return marker?.name ? [marker.name] : []
}

export function splitList(value) {
  return [
    ...new Set(
      String(value ?? '')
        .split(/[\n,]/)
        .map((entry) => entry.trim())
        .filter(Boolean),
    ),
  ]
}

export function joinList(list) {
  return (list ?? []).join(', ')
}

export function argvToText(args) {
  return (args ?? []).join('\n')
}

export function textToArgv(value) {
  return String(value ?? '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
}

// A folder can be typed as ~/work, /Users/me/work, or with a trailing slash.
// The client cannot expand ~ (HOME lives on the server), so compare a trimmed,
// slash-normalized form and let the server do the real duplicate check.
export function pathKey(value) {
  const trimmed = text(value).replace(/\/+$/, '')
  return trimmed || '/'
}

export function displayFolder(entry) {
  return text(entry?.label) || text(entry?.path) || '—'
}

export function addFolder(list, path, label = '') {
  const value = text(path)
  if (!value) return { list, error: 'Type a folder path first' }
  const key = pathKey(value)
  if ((list ?? []).some((entry) => pathKey(entry.path) === key)) {
    return { list, error: `${value} is already in the list` }
  }
  return { list: [...(list ?? []), { path: value, label: text(label) }], error: '' }
}

export function removeAt(list, index) {
  return (list ?? []).filter((_, at) => at !== index)
}

export function updateAt(list, index, patch) {
  return (list ?? []).map((entry, at) => (at === index ? { ...entry, ...patch } : entry))
}

export function emptyMarker(index = 1) {
  return {
    id: `custom-${index}`,
    label: '',
    kind: 'dir',
    names: [],
    color: 'gray',
    weight: 50,
    strength: 'strong',
    openers: [],
  }
}

export function emptyOpener(index = 1) {
  return {
    id: `custom-app-${index}`,
    label: '',
    icon: 'app',
    color: 'gray',
    rank: 100,
    handler: 'spawn',
    bin: '',
    args: ['{path}'],
    detect: { kind: 'binary', names: [], paths: [] },
  }
}

// A row's own record, with the annotations (`inherited`, `exists`, `available`)
// removed. This is also the shape the dirty check compares.
export function markerRecord(marker) {
  return {
    id: text(marker?.id),
    label: text(marker?.label),
    kind: marker?.kind ?? 'dir',
    names: markerNames(marker),
    color: marker?.color ?? 'gray',
    weight: Number(marker?.weight ?? 0),
    strength: marker?.strength ?? 'strong',
    openers: Array.isArray(marker?.openers) ? marker.openers : [],
  }
}

export function openerRecord(opener) {
  const detect = opener?.detect ?? {}
  const names = Array.isArray(detect.names) ? detect.names.filter(Boolean) : []
  const paths = Array.isArray(detect.paths) ? detect.paths.filter(Boolean) : []
  const path = text(detect.path)
  return {
    id: text(opener?.id),
    label: text(opener?.label),
    icon: opener?.icon ?? 'app',
    color: opener?.color ?? 'gray',
    rank: Number(opener?.rank ?? 0),
    handler: opener?.handler === 'openchamber' ? 'openchamber' : 'spawn',
    bin: text(opener?.bin),
    args: Array.isArray(opener?.args) ? opener.args : [],
    // Omit empty arrays so an untouched detector is byte-identical to the
    // shipped default and the server writes no override for it.
    detect: {
      kind: detect.kind ?? 'always',
      ...(names.length ? { names } : {}),
      ...(paths.length ? { paths } : {}),
      ...(path ? { path } : {}),
    },
  }
}

// The editable subset of the server view: everything the form can change, with
// no per-row UI state. Stable key order makes a JSON string a usable snapshot.
export function cleanForm(form) {
  return {
    roots: (form?.roots ?? []).map((entry) => ({
      path: text(entry.path),
      label: text(entry.label),
    })),
    includes: (form?.includes ?? []).map((entry) => ({
      path: text(entry.path),
      label: text(entry.label),
    })),
    depth: Number(form?.depth ?? 3),
    ignores: (form?.ignores ?? []).map((entry) => text(entry)),
    ignoreDefaults: form?.ignoreDefaults !== false,
    markers: (form?.markers ?? []).map(markerRecord),
    openers: (form?.openers ?? []).map(openerRecord),
  }
}

export function formSnapshot(form) {
  return JSON.stringify(cleanForm(form))
}

export function isDirty(form, baseline) {
  if (!form || !baseline) return false
  return formSnapshot(form) !== formSnapshot(baseline)
}

// Validation errors arrive as `{ field, message }`, where field looks like
// `roots[2].path` or `openers.intellij.detect.kind`. Components look errors up
// by field, so keep the first message per field.
export function errorIndex(errors) {
  const index = {}
  for (const entry of errors ?? []) {
    if (entry?.field && !index[entry.field]) index[entry.field] = entry.message
  }
  return index
}

export function fieldError(errors, field) {
  return errors?.[field] ?? null
}

export function rowFieldError(errors, field, index, key) {
  if (!errors) return null
  return errors[`${field}[${index}]${key ? `.${key}` : ''}`] ?? null
}

export function rowErrors(errors, field, index, keys) {
  const out = {}
  if (!errors) return out
  const prefix = `${field}[${index}].`
  for (const [key, message] of Object.entries(errors)) {
    if (key.startsWith(prefix)) out[key.slice(prefix.length)] = message
  }
  return out
}

export function countErrors(errors) {
  return Object.keys(errors ?? {}).length
}

export function summarizeConfig(view) {
  if (!view) return ''
  const roots = view.form?.roots?.length ?? 0
  const includes = view.form?.includes?.length ?? 0
  return `${roots} ${roots === 1 ? 'root' : 'roots'}${
    includes ? ` · ${includes} included` : ''
  } · depth ${view.form?.depth ?? 3}`
}

export function resetMarker(marker, defaults) {
  const found = (defaults?.markers ?? []).find((entry) => entry.id === marker.id)
  return found ? { ...structuredClone(found), inherited: true } : null
}

export function resetOpener(opener, defaults) {
  const found = (defaults?.openers ?? []).find((entry) => entry.id === opener.id)
  return found ? { ...structuredClone(found), inherited: true } : null
}

// Effective view shown in the JSON drawer's read-only tab.
export function effectiveJson(form) {
  return JSON.stringify(cleanForm(form), null, 2)
}
