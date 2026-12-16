import { createHash } from 'node:crypto'
import { execFile, spawn } from 'node:child_process'
import {
  accessSync,
  appendFileSync,
  chmodSync,
  constants,
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import { readdir, realpath, stat } from 'node:fs/promises'
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { HOME, PROJECTS_CONFIG_FILE } from './config.mjs'
import {
  DEFAULT_DEPTH,
  DEFAULT_IGNORES,
  DEFAULT_MARKERS,
  DEFAULT_OPENERS,
} from './projectRegistry.mjs'
import { HttpError } from './jobs.mjs'
import { probeTcp } from './probe.mjs'

const MAX_PROJECTS = 1000
const ROOT_BUDGET_MS = 8000
const GIT_CONCURRENCY = 8

// ---------- pure helpers (these carry the tests) ----------

export function expandHome(value, home = HOME) {
  if (typeof value !== 'string') return ''
  const text = value.trim()
  if (!text) return ''
  if (text === '~') return home
  return text.startsWith('~/') ? join(home, text.slice(2)) : text
}

export function displayPath(abs, home = HOME) {
  if (!abs) return ''
  if (abs === home) return '~'
  return abs.startsWith(`${home}${sep}`) ? `~${abs.slice(home.length)}` : abs
}

export function projectId(absPath) {
  const digest = createHash('sha256').update(String(absPath)).digest('base64url')
  return `prj_${digest.slice(0, 22)}`
}

// A prefix test is not enough: `/a/ab` is not inside `/a`, and `..` must not
// leave the folder. `relative` answers both.
export function isInside(child, parent) {
  if (!child || !parent) return false
  if (child === parent) return true
  const rel = relative(parent, child)
  return Boolean(rel) && rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel)
}

export function globMatch(pattern, name) {
  const source = String(pattern)
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/\*/g, '.*')
    .replace(/\?/g, '.')
  try {
    return new RegExp(`^${source}$`, 'i').test(name)
  } catch {
    return false
  }
}

function namesOf(marker) {
  if (Array.isArray(marker.names) && marker.names.length) return marker.names
  return marker.name ? [marker.name] : []
}

export function matchMarkers(entries, markers, { strength = 'strong' } = {}) {
  const names = entries.map((entry) => entry.name)
  const listed = new Set(names)
  const hits = []

  for (const marker of markers) {
    if (!marker || marker.strength !== strength) continue
    const candidates = namesOf(marker)
    const hit = candidates.some((candidate) => {
      if (marker.kind === 'glob') return names.some((entry) => globMatch(candidate, entry))
      if (!listed.has(candidate)) return false
      const entry = entries.find((item) => item.name === candidate)
      if (!entry) return false
      if (marker.kind === 'dir') return entry.isDirectory()
      if (marker.kind === 'file') return entry.isFile()
      return entry.isDirectory() || entry.isFile()
    })
    if (hit) hits.push(marker.id)
  }

  return hits
}

export function shouldIgnore(name, ignores = DEFAULT_IGNORES) {
  if (!name) return true
  if (name.startsWith('.')) return true
  return ignores.some((entry) => entry.toLowerCase() === name.toLowerCase())
}

export function rankOpeners(markerIds, markers, openers) {
  const found = new Set(markerIds)
  const contributing = markers
    .filter((marker) => found.has(marker.id) && marker.openers?.length)
    .sort((a, b) => (b.weight ?? 0) - (a.weight ?? 0) || a.id.localeCompare(b.id))

  const ranked = []
  const push = (id) => {
    if (!openers.some((opener) => opener.id === id)) return
    if (!ranked.includes(id)) ranked.push(id)
  }

  for (const marker of contributing) for (const id of marker.openers) push(id)

  const rest = [...openers].sort(
    (a, b) => (a.rank ?? 100) - (b.rank ?? 100) || a.label.localeCompare(b.label),
  )
  for (const opener of rest) push(opener.id)
  return ranked
}

export function mergeById(defaults, overrides) {
  const merged = new Map(defaults.map((entry) => [entry.id, { ...entry }]))
  if (!Array.isArray(overrides)) return [...merged.values()]

  for (const entry of overrides) {
    if (!entry || typeof entry !== 'object') continue
    const id = typeof entry.id === 'string' ? entry.id.trim() : ''
    if (!id) continue
    if (entry.disabled === true) {
      merged.delete(id)
      continue
    }
    merged.set(id, { ...(merged.get(id) ?? { id }), ...entry, id })
  }
  return [...merged.values()]
}

function cleanMarker(marker) {
  if (!marker?.id) return null
  const names = (Array.isArray(marker.names) ? marker.names : [marker.name])
    .filter((name) => typeof name === 'string' && name.trim())
    .map((name) => name.trim())
  if (!names.length) return null

  return {
    id: marker.id,
    label: marker.label ?? marker.id,
    kind: ['dir', 'file', 'glob', 'any'].includes(marker.kind) ? marker.kind : 'file',
    name: names[0],
    names,
    color: marker.color ?? 'gray',
    weight: Number.isFinite(marker.weight) ? marker.weight : 10,
    strength: marker.strength === 'weak' ? 'weak' : 'strong',
    openers: Array.isArray(marker.openers)
      ? marker.openers.filter((id) => typeof id === 'string' && id)
      : [],
  }
}

function cleanOpener(opener) {
  if (!opener?.id) return null
  const args = Array.isArray(opener.args)
    ? opener.args.filter((arg) => typeof arg === 'string')
    : []
  const handler = opener.handler === 'openchamber' ? 'openchamber' : 'spawn'
  const detect = opener.detect ?? { kind: 'always' }

  // An explicit record, not a spread: the editor sends drafts with UI-only
  // fields, and none of those should ever reach the file or the API.
  return {
    id: opener.id,
    label: opener.label ?? opener.id,
    icon: opener.icon ?? 'app',
    color: opener.color ?? 'gray',
    rank: Number.isFinite(opener.rank) ? opener.rank : 100,
    handler,
    ...(typeof opener.bin === 'string' && opener.bin ? { bin: opener.bin } : {}),
    args,
    detect: {
      kind: detect.kind ?? 'always',
      ...(Array.isArray(detect.names) && detect.names.some((name) => typeof name === 'string' && name)
        ? { names: detect.names.filter((name) => typeof name === 'string' && name) }
        : {}),
      ...(Array.isArray(detect.paths) && detect.paths.some((entry) => typeof entry === 'string' && entry)
        ? { paths: detect.paths.filter((entry) => typeof entry === 'string' && entry) }
        : {}),
      ...(typeof detect.path === 'string' && detect.path ? { path: detect.path } : {}),
    },
  }
}

function overriddenIds(raw, key) {
  const out = new Set()
  const list = Array.isArray(raw?.[key]) ? raw[key] : []
  for (const entry of list) {
    if (!entry || typeof entry !== 'object') continue
    if (typeof entry.id !== 'string' || !entry.id) continue
    if (entry.disabled === true) continue
    out.add(entry.id)
  }
  return out
}

export function buildRegistry(raw, { home = HOME, path = '' } = {}) {
  // An explicit empty list means "no roots", which is different from "use the
  // default"; only a missing key falls back. The default follows `home` so a
  // test or a different account never inherits this machine's path.
  const rootsRaw = Array.isArray(raw?.roots) ? raw.roots : [{ path: join(home, 'codes') }]
  const roots = rootsRaw
    .map((entry) => {
      const value = typeof entry === 'string' ? { path: entry } : entry ?? {}
      const abs = resolve(expandHome(value.path, home))
      if (!abs || !isAbsolute(abs)) return null
      return { path: abs, label: String(value.label ?? '').trim() || displayPath(abs, home) }
    })
    .filter(Boolean)

  const includes = (Array.isArray(raw?.includes) ? raw.includes : [])
    .map((entry) => {
      const value = typeof entry === 'string' ? { path: entry } : entry ?? {}
      const abs = resolve(expandHome(value.path, home))
      return abs ? { path: abs, label: String(value.label ?? '').trim() || displayPath(abs, home) } : null
    })
    .filter(Boolean)

  const depth = Number.isFinite(raw?.depth) ? Math.min(Math.max(Math.trunc(raw.depth), 1), 5) : DEFAULT_DEPTH
  // `ignoreDefaults: false` lets a custom list replace the built-ins instead of
  // extending them; the editor writes it when a default entry is removed.
  const ignoreDefaults = raw?.ignoreDefaults !== false
  const customIgnores = (Array.isArray(raw?.ignores) ? raw.ignores : []).filter(
    (entry) => typeof entry === 'string' && entry.trim(),
  )
  const ignores = [
    ...new Set([...(ignoreDefaults ? DEFAULT_IGNORES : []), ...customIgnores].filter(Boolean)),
  ]

  const markers = mergeById(DEFAULT_MARKERS, raw?.markers)
    .map(cleanMarker)
    .filter(Boolean)
  const openers = mergeById(DEFAULT_OPENERS, raw?.openers)
    .map(cleanOpener)
    .filter(Boolean)

  return {
    path,
    source: raw ? 'config' : 'defaults',
    roots,
    includes,
    depth,
    ignores,
    ignoreDefaults,
    markers,
    openers,
    overridden: {
      markers: overriddenIds(raw, 'markers'),
      openers: overriddenIds(raw, 'openers'),
    },
  }
}

function readRegistryFile(configFile) {
  try {
    return { raw: JSON.parse(readFileSync(configFile, 'utf8')) }
  } catch (error) {
    if (error?.code === 'ENOENT') return { raw: null }
    return { raw: null, error: `projects.json could not be read: ${error.message}` }
  }
}

export function loadRegistry({ configFile = PROJECTS_CONFIG_FILE, home = HOME } = {}) {
  const { raw, error } = readRegistryFile(configFile)
  return { ...buildRegistry(raw, { home, path: configFile }), error: error ?? null }
}

// ---------- config editing ----------

const MANAGED_CONFIG_KEYS = new Set([
  'roots',
  'includes',
  'depth',
  'ignores',
  'ignoreDefaults',
  'markers',
  'openers',
])
const MARKER_KINDS = new Set(['dir', 'file', 'glob', 'any'])
const DETECT_KINDS = new Set(['binary', 'bundle', 'always', 'openchamber'])
const ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]*$/
const MAX_ROOTS = 20
const MAX_INCLUDES = 100
const MAX_MARKERS = 200
const MAX_OPENERS = 100
const MAX_IGNORES = 200

export function hashConfig(text) {
  return createHash('sha256').update(text ?? '').digest('hex')
}

export function readConfigFile(configFile) {
  try {
    return { exists: true, text: readFileSync(configFile, 'utf8') }
  } catch (error) {
    if (error?.code === 'ENOENT') return { exists: false, text: '' }
    throw new HttpError(500, `Could not read ${configFile}: ${error.message}`)
  }
}

function pathEntry(value) {
  if (typeof value === 'string') return { path: value, label: '' }
  if (value && typeof value === 'object') {
    return {
      path: typeof value.path === 'string' ? value.path : '',
      label: typeof value.label === 'string' ? value.label : '',
    }
  }
  return { path: '', label: '' }
}

export function defaultsView(home = HOME) {
  const defaultRoot = join(home, 'codes')
  return {
    roots: [{ path: defaultRoot, label: displayPath(defaultRoot, home) }],
    depth: DEFAULT_DEPTH,
    ignores: [...DEFAULT_IGNORES],
    markers: DEFAULT_MARKERS.map(cleanMarker).filter(Boolean),
    openers: DEFAULT_OPENERS.map(cleanOpener).filter(Boolean),
  }
}

export function formFromRegistry(registry, home = HOME) {
  return {
    roots: registry.roots.map((entry) => ({ ...entry, exists: isDirectory(entry.path) })),
    includes: registry.includes.map((entry) => ({ ...entry, exists: isDirectory(entry.path) })),
    depth: registry.depth,
    ignores: registry.ignores,
    ignoreDefaults: registry.ignoreDefaults,
    markers: registry.markers.map((marker) => ({
      ...marker,
      inherited: !registry.overridden.markers.has(marker.id),
    })),
    openers: registry.openers.map((opener) => ({
      ...opener,
      inherited: !registry.overridden.openers.has(opener.id),
    })),
  }
}

export function configState({ configFile = PROJECTS_CONFIG_FILE, home = HOME } = {}) {
  const { exists, text } = readConfigFile(configFile)
  let raw = null
  let parseError = null
  if (exists) {
    try {
      raw = JSON.parse(text)
    } catch (error) {
      parseError = error.message
    }
  }

  const registry = buildRegistry(raw, { home, path: configFile })
  return {
    path: configFile,
    label: displayPath(configFile, home),
    exists,
    text: exists ? text : '',
    hash: exists ? hashConfig(text) : null,
    source: raw ? 'config' : 'defaults',
    parseError,
    form: formFromRegistry(registry, home),
    defaults: defaultsView(home),
  }
}

// Every error carries a `field` the drawers can match back to an input:
// `roots[2].path`, `markers.idea.label`, `openers.intellij.detect.kind`.
export function validateForm(form, { home = HOME, requireFolders = true } = {}) {
  const errors = []
  const warnings = []
  const add = (field, message) => errors.push({ field, message })
  const warn = (field, message) => warnings.push({ field, message })

  if (!form || typeof form !== 'object' || Array.isArray(form)) {
    return { errors: [{ field: 'config', message: 'Config must be an object' }], warnings }
  }

  const seenPaths = new Map()
  function checkFolders(value, field, { cap, label }) {
    if (!Array.isArray(value)) {
      add(field, `${label} must be a list`)
      return []
    }
    if (value.length > cap) add(field, `At most ${cap} entries`)
    return value
      .map((entry, index) => {
        const at = `${field}[${index}]`
        const spec = pathEntry(entry)
        if (!spec.path.trim()) {
          add(`${at}.path`, 'Path is required')
          return null
        }
        const expanded = expandHome(spec.path.trim(), home)
        if (!isAbsolute(expanded)) {
          add(`${at}.path`, 'Use an absolute path or ~/…')
          return null
        }
        const abs = resolve(expanded)
        const key = realPath(abs)
        if (seenPaths.has(key)) {
          add(`${at}.path`, `Already used by ${seenPaths.get(key)}`)
        } else {
          seenPaths.set(key, at)
        }
        if (!isDirectory(abs)) warn(`${at}.path`, 'Folder not found; it can still be saved')
        return abs
      })
      .filter(Boolean)
  }

  const roots = checkFolders(form.roots, 'roots', { cap: MAX_ROOTS, label: 'Roots' })
  const includes = checkFolders(form.includes ?? [], 'includes', {
    cap: MAX_INCLUDES,
    label: 'Includes',
  })
  if (requireFolders && !roots.length && !includes.length) {
    add('roots', 'Add at least one folder to scan')
  }

  if (!Number.isInteger(form.depth) || form.depth < 1 || form.depth > 5) {
    add('depth', 'Depth must be a whole number from 1 to 5')
  }

  if (!Array.isArray(form.ignores)) {
    add('ignores', 'Ignores must be a list')
  } else {
    if (form.ignores.length > MAX_IGNORES) add('ignores', `At most ${MAX_IGNORES} ignore entries`)
    form.ignores.forEach((entry, index) => {
      if (typeof entry !== 'string' || !entry.trim()) {
        add(`ignores[${index}]`, 'Folder name is required')
      } else if (/[/\\]/.test(entry)) {
        add(`ignores[${index}]`, 'Use a folder name, not a path')
      }
    })
  }

  const openerIds = new Set()
  if (!Array.isArray(form.openers)) {
    add('openers', 'Apps must be a list')
  } else {
    if (form.openers.length > MAX_OPENERS) add('openers', `At most ${MAX_OPENERS} apps`)
    form.openers.forEach((opener, index) => {
      const at = `openers[${index}]`
      if (!opener || typeof opener !== 'object') {
        add(at, 'App must be an object')
        return
      }
      const id = typeof opener.id === 'string' ? opener.id.trim() : ''
      if (!ID_PATTERN.test(id)) add(`${at}.id`, 'Use letters, digits, dot, dash, underscore')
      else if (openerIds.has(id)) add(`${at}.id`, 'Duplicate app id')
      else openerIds.add(id)

      if (!String(opener.label ?? '').trim()) add(`${at}.label`, 'Label is required')
      if (!Number.isFinite(opener.rank)) add(`${at}.rank`, 'Rank must be a number')

      const handler = opener.handler === 'openchamber' ? 'openchamber' : 'spawn'
      const detect = opener.detect ?? {}
      if (!DETECT_KINDS.has(detect.kind)) {
        add(`${at}.detect.kind`, 'Unknown detection rule')
      } else if (detect.kind === 'binary') {
        const names = (detect.names ?? []).filter((name) => typeof name === 'string' && name.trim())
        const paths = (detect.paths ?? []).filter((entry) => typeof entry === 'string' && entry.trim())
        if (!names.length && !paths.length) add(`${at}.detect`, 'Add a command name or a path')
      } else if (detect.kind === 'bundle' && !String(detect.path ?? '').trim()) {
        add(`${at}.detect.path`, 'Bundle path is required')
      }

      if (handler === 'spawn') {
        const hasBin = typeof opener.bin === 'string' && opener.bin.trim()
        if (!hasBin && detect.kind !== 'binary') add(`${at}.bin`, 'Add the executable to launch')
      }

      if (opener.args !== undefined && (!Array.isArray(opener.args) || opener.args.some((arg) => typeof arg !== 'string'))) {
        add(`${at}.args`, 'Arguments must be a list of strings')
      } else if (
        handler === 'spawn' &&
        detect.kind !== 'always' &&
        !(opener.args ?? []).some((arg) => typeof arg === 'string' && arg.includes('{path}'))
      ) {
        warn(`${at}.args`, 'No {path} argument — the folder will not be passed')
      }
    })
  }

  if (!Array.isArray(form.markers)) {
    add('markers', 'Markers must be a list')
  } else {
    if (form.markers.length > MAX_MARKERS) add('markers', `At most ${MAX_MARKERS} markers`)
    const markerIds = new Set()
    form.markers.forEach((marker, index) => {
      const at = `markers[${index}]`
      if (!marker || typeof marker !== 'object') {
        add(at, 'Marker must be an object')
        return
      }
      const id = typeof marker.id === 'string' ? marker.id.trim() : ''
      if (!ID_PATTERN.test(id)) add(`${at}.id`, 'Use letters, digits, dot, dash, underscore')
      else if (markerIds.has(id)) add(`${at}.id`, 'Duplicate marker id')
      else markerIds.add(id)

      if (!String(marker.label ?? '').trim()) add(`${at}.label`, 'Label is required')
      if (!MARKER_KINDS.has(marker.kind)) add(`${at}.kind`, 'Kind must be dir, file, glob, or any')

      const names = Array.isArray(marker.names)
        ? marker.names.filter((name) => typeof name === 'string' && name.trim())
        : typeof marker.name === 'string' && marker.name.trim()
          ? [marker.name]
          : []
      if (!names.length) add(`${at}.names`, 'Add at least one file or folder name')

      if (!Number.isFinite(marker.weight)) {
        add(`${at}.weight`, 'Weight must be a number')
      }
      if (!['strong', 'weak'].includes(marker.strength ?? 'strong')) {
        add(`${at}.strength`, 'Strength must be strong or weak')
      }

      if (marker.openers !== undefined) {
        if (!Array.isArray(marker.openers) || marker.openers.some((id) => typeof id !== 'string')) {
          add(`${at}.openers`, 'Opener affinity must be a list of app ids')
        } else {
          for (const openerId of marker.openers) {
            if (!openerIds.has(openerId)) {
              warn(`${at}.openers`, `Unknown app id "${openerId}" — ignored when ranking`)
            }
          }
        }
      }
    })
  }

  return { errors, warnings }
}

// Raw text is edited by hand, so check the file's shape first (duplicate ids,
// wrong entry types) and then validate the effective result of merging it.
export function validateRawConfig(raw, { home = HOME } = {}) {
  const errors = []
  const warnings = []
  const add = (field, message) => errors.push({ field, message })

  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { errors: [{ field: 'text', message: 'The top level must be a JSON object' }], warnings }
  }

  const checkPaths = (value, field) => {
    if (value === undefined) return
    if (!Array.isArray(value)) {
      add(field, 'Must be a list of paths')
      return
    }
    value.forEach((entry, index) => {
      if (typeof entry === 'string') {
        if (!entry.trim()) add(`${field}[${index}]`, 'Path is required')
        return
      }
      if (!entry || typeof entry !== 'object' || typeof entry.path !== 'string' || !entry.path.trim()) {
        add(`${field}[${index}]`, 'Use a path string or { "path": …, "label": … }')
      }
    })
  }
  checkPaths(raw.roots, 'roots')
  checkPaths(raw.includes, 'includes')

  if (raw.depth !== undefined && (!Number.isInteger(raw.depth) || raw.depth < 1 || raw.depth > 5)) {
    add('depth', 'Depth must be a whole number from 1 to 5')
  }
  if (
    raw.ignores !== undefined &&
    (!Array.isArray(raw.ignores) || raw.ignores.some((entry) => typeof entry !== 'string'))
  ) {
    add('ignores', 'Ignores must be a list of folder names')
  }
  if (raw.ignoreDefaults !== undefined && typeof raw.ignoreDefaults !== 'boolean') {
    add('ignoreDefaults', 'ignoreDefaults must be true or false')
  }

  const checkTable = (value, field) => {
    if (value === undefined) return
    if (!Array.isArray(value)) {
      add(field, 'Must be a list')
      return
    }
    const ids = new Set()
    value.forEach((entry, index) => {
      if (!entry || typeof entry !== 'object') {
        add(`${field}[${index}]`, 'Must be an object')
        return
      }
      const id = typeof entry.id === 'string' ? entry.id.trim() : ''
      if (!ID_PATTERN.test(id)) add(`${field}[${index}].id`, 'Use letters, digits, dot, dash, underscore')
      else if (ids.has(id)) add(`${field}[${index}].id`, 'Duplicate id')
      else ids.add(id)
    })
  }
  checkTable(raw.markers, 'markers')
  checkTable(raw.openers, 'openers')

  const effective = validateForm(formFromRegistry(buildRegistry(raw, { home }), home), {
    home,
    requireFolders: false,
  })
  return {
    errors: [...errors, ...effective.errors],
    warnings: [...warnings, ...effective.warnings],
  }
}

// Stable stringify: key order in the client draft must never count as a change.
function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`
  if (value && typeof value === 'object') {
    return `{${Object.keys(value)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonical(value[key])}`)
      .join(',')}}`
  }
  return JSON.stringify(value ?? null)
}

function markerRecord(marker) {
  const cleaned = cleanMarker(marker)
  if (!cleaned) return null
  return {
    id: cleaned.id,
    label: cleaned.label,
    kind: cleaned.kind,
    ...(cleaned.names.length > 1 ? { names: cleaned.names } : { name: cleaned.names[0] }),
    color: cleaned.color,
    weight: cleaned.weight,
    strength: cleaned.strength,
    ...(cleaned.openers.length ? { openers: cleaned.openers } : {}),
  }
}

function openerRecord(opener) {
  const cleaned = cleanOpener(opener)
  if (!cleaned) return null
  return {
    id: cleaned.id,
    label: cleaned.label,
    icon: cleaned.icon,
    color: cleaned.color,
    rank: cleaned.rank,
    ...(cleaned.bin ? { bin: cleaned.bin } : {}),
    ...(cleaned.args.length ? { args: cleaned.args } : {}),
    detect: cleaned.detect,
    ...(cleaned.handler !== 'spawn' ? { handler: cleaned.handler } : {}),
  }
}

// The edited form is the complete, effective table. The file only keeps the
// entries that differ from the defaults; a missing default becomes a disabled
// stub so a later default cannot resurrect an entry the reader deleted.
function tableOverrides(defaults, effective, toRecord) {
  const records = new Map()
  for (const entry of effective) {
    const record = toRecord(entry)
    if (record) records.set(record.id, record)
  }

  const out = []
  for (const def of defaults) {
    const record = records.get(def.id)
    if (!record) {
      out.push({ id: def.id, disabled: true })
      continue
    }
    if (canonical(record) !== canonical(toRecord(def))) out.push(record)
    records.delete(def.id)
  }
  for (const record of records.values()) out.push(record)
  return out
}

function rootsRecord(list, home) {
  return list.map((entry) => {
    const spec = pathEntry(entry)
    const abs = resolve(expandHome(spec.path.trim(), home))
    const display = displayPath(abs, home)
    const label = String(spec.label ?? '').trim()
    return label && label !== display ? { path: abs, label } : abs
  })
}

export function serializeForm(form, existingRaw = null, { home = HOME } = {}) {
  const next = {}

  const roots = rootsRecord(form.roots ?? [], home)
  if (canonical(roots) !== canonical([resolve(join(home, 'codes'))])) next.roots = roots

  const includes = rootsRecord(form.includes ?? [], home)
  if (includes.length) next.includes = includes

  if (form.depth !== DEFAULT_DEPTH) next.depth = form.depth

  const ignores = [...new Set((form.ignores ?? []).map((entry) => String(entry).trim()).filter(Boolean))]
  const ignoreDefaults = form.ignoreDefaults !== false
  const defaultsLower = DEFAULT_IGNORES.map((entry) => entry.toLowerCase())
  const ignoresLower = ignores.map((entry) => entry.toLowerCase())
  const coversDefaults = defaultsLower.every((entry) => ignoresLower.includes(entry))
  // The effective list is what matters: a list that equals the built-ins needs
  // no keys at all, even if `ignoreDefaults` was previously written as false.
  const exactlyDefaults =
    ignores.length === DEFAULT_IGNORES.length &&
    coversDefaults &&
    defaultsLower.every((entry) => ignoresLower.filter((item) => item === entry).length === 1)
  if (exactlyDefaults) {
    // inherit the built-in list
  } else if (ignoreDefaults && coversDefaults) {
    next.ignores = ignores.filter(
      (entry) => !DEFAULT_IGNORES.some((def) => def.toLowerCase() === entry.toLowerCase()),
    )
  } else {
    next.ignores = ignores
    next.ignoreDefaults = false
  }

  const markerOverrides = tableOverrides(DEFAULT_MARKERS, form.markers ?? [], markerRecord)
  if (markerOverrides.length) next.markers = markerOverrides

  const openerOverrides = tableOverrides(DEFAULT_OPENERS, form.openers ?? [], openerRecord)
  if (openerOverrides.length) next.openers = openerOverrides

  // Unknown keys belong to the reader: keep them so a hand-written note or a
  // future option survives an edit made in the form.
  for (const [key, value] of Object.entries(existingRaw ?? {})) {
    if (!MANAGED_CONFIG_KEYS.has(key)) next[key] = value
  }

  return next
}

export function writeConfigFile(configFile, text) {
  mkdirSync(dirname(configFile), { recursive: true })
  if (existsSync(configFile)) {
    try {
      copyFileSync(configFile, `${configFile}.bak`)
    } catch {
      // a missing backup is not worth failing the save
    }
  }

  const temp = `${configFile}.${process.pid}.tmp`
  try {
    writeFileSync(temp, text, { mode: 0o600 })
    try {
      chmodSync(temp, 0o600)
    } catch {
      // best effort on non-POSIX filesystems
    }
    renameSync(temp, configFile)
  } catch (error) {
    try {
      unlinkSync(temp)
    } catch {
      // the temp file may not exist
    }
    throw new HttpError(500, `Could not write ${configFile}: ${error.message}`)
  }
}

function appleScriptString(value) {
  return String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"')
}

export function pickFolderWithDialog({ defaultPath, home = HOME } = {}) {
  const prompt = 'Choose a folder to scan for projects'
  const location =
    defaultPath && isAbsolute(defaultPath)
      ? ` default location POSIX file "${appleScriptString(defaultPath)}"`
      : ''
  const script = `set chosen to choose folder with prompt "${prompt}"${location}\nPOSIX path of chosen`

  return new Promise((resolvePromise) => {
    execFile(
      'osascript',
      ['-e', script],
      { timeout: 120_000, encoding: 'utf8' },
      (error, stdout, stderr) => {
        resolvePromise({
          code: error ? (typeof error.code === 'number' ? error.code : -1) : 0,
          out: stdout ?? '',
          err: stderr ?? '',
          timedOut: Boolean(error?.killed),
        })
      },
    )
  })
}

// ---------- openers ----------

export function openChamberPort(home = HOME) {
  try {
    const settings = JSON.parse(readFileSync(join(home, '.config', 'openchamber', 'settings.json'), 'utf8'))
    const port = Number(settings?.desktopLocalPort)
    return Number.isInteger(port) && port > 0 && port <= 65535 ? port : null
  } catch {
    return null
  }
}

function findOnPath(name, pathValue) {
  const dirs = String(pathValue ?? '').split(':').filter(Boolean)
  for (const dir of dirs) {
    const candidate = join(dir, name)
    try {
      accessSync(candidate, constants.X_OK)
      return candidate
    } catch {
      // try the next directory
    }
  }
  return null
}

export function openerAvailability(opener, { home = HOME, env = process.env } = {}) {
  const detect = opener.detect ?? { kind: 'always' }

  if (opener.handler === 'openchamber' || detect.kind === 'openchamber') {
    const port = openChamberPort(home)
    return port
      ? { available: true, port, reason: null }
      : { available: false, reason: 'OpenChamber settings/port not found' }
  }

  if (detect.kind === 'always') return { available: true, reason: null }

  if (detect.kind === 'bundle') {
    if (!detect.path) return { available: false, reason: 'No bundle path configured' }
    return existsSync(detect.path)
      ? { available: true, bin: opener.bin ?? detect.path, reason: null }
      : { available: false, reason: `${detect.path} is missing` }
  }

  if (detect.kind === 'binary') {
    for (const candidate of detect.paths ?? []) {
      if (existsSync(candidate)) return { available: true, bin: candidate, reason: null }
    }
    for (const name of detect.names ?? []) {
      const found = findOnPath(name, env.PATH)
      if (found) return { available: true, bin: found, reason: null }
    }
    return {
      available: false,
      reason: `${(detect.names ?? []).join(' / ') || 'command'} not found on PATH`,
    }
  }

  return { available: false, reason: 'Unknown detection rule' }
}

function publicOpener(opener, availability) {
  const command =
    opener.handler === 'openchamber'
      ? 'session create --dir {path}'
      : [availability.bin ?? opener.bin ?? opener.detect?.path ?? opener.id, ...(opener.args ?? [])].join(' ')

  return {
    id: opener.id,
    label: opener.label,
    icon: opener.icon,
    color: opener.color,
    rank: opener.rank,
    handler: opener.handler,
    available: Boolean(availability.available),
    reason: availability.reason ?? null,
    command,
  }
}

async function describeOpeners(openers, { home, env, probe }) {
  return Promise.all(
    openers.map(async (opener) => {
      const availability = openerAvailability(opener, { home, env })
      if (availability.available && opener.handler === 'openchamber') {
        const alive = await probe({ port: availability.port, timeoutMs: 400 })
        if (!alive) {
          return publicOpener(opener, {
            available: false,
            reason: `OpenChamber is not running on port ${availability.port}`,
          })
        }
      }
      return publicOpener(opener, availability)
    }),
  )
}

// ---------- scanning ----------

function isDirectory(path) {
  try {
    return statSync(path).isDirectory()
  } catch {
    return false
  }
}

function realPath(path) {
  try {
    return realpathSync.native(path)
  } catch {
    return path
  }
}

export async function scanRoot(
  rootPath,
  {
    markers,
    depth = DEFAULT_DEPTH,
    ignores = DEFAULT_IGNORES,
    deadline = Infinity,
    maxProjects = MAX_PROJECTS,
    now = Date.now,
  },
) {
  const projects = []
  const errors = []
  let truncated = false

  async function walk(dir, level) {
    if (projects.length >= maxProjects || now() > deadline) {
      truncated = true
      return
    }

    let entries
    try {
      entries = await readdir(dir, { withFileTypes: true })
    } catch (error) {
      errors.push({ path: dir, message: error?.code ?? error?.message ?? 'unreadable' })
      return
    }

    const strong = matchMarkers(entries, markers, { strength: 'strong' })
    if (strong.length) {
      projects.push({
        path: dir,
        markers: strong,
        weak: matchMarkers(entries, markers, { strength: 'weak' }),
      })
      return
    }

    if (level >= depth) return

    const children = entries
      .filter(
        (entry) => entry.isDirectory() && !entry.isSymbolicLink() && !shouldIgnore(entry.name, ignores),
      )
      .sort((a, b) => a.name.localeCompare(b.name))

    for (const child of children) {
      await walk(join(dir, child.name), level + 1)
      if (projects.length >= maxProjects || now() > deadline) {
        truncated = true
        break
      }
    }
  }

  await walk(realPath(rootPath), 0)
  return { projects, errors, truncated }
}

// ---------- spawn helpers ----------

function execFileText(bin, args, { timeout = 2500 } = {}) {
  return new Promise((resolvePromise) => {
    execFile(
      bin,
      args,
      { timeout, maxBuffer: 4 * 1024 * 1024, encoding: 'utf8' },
      (error, stdout, stderr) => {
        resolvePromise({
          code: error ? (typeof error.code === 'number' ? error.code : -1) : 0,
          out: stdout ?? '',
          err: stderr ?? '',
        })
      },
    )
  })
}

async function gitInfo(run, path) {
  const branch = await run('git', ['-C', path, 'rev-parse', '--abbrev-ref', 'HEAD'], {
    timeout: 2000,
  })
  if (branch.code !== 0) return null

  const name = branch.out.trim()
  let label = name
  if (!label || label === 'HEAD') {
    const short = await run('git', ['-C', path, 'rev-parse', '--short', 'HEAD'], { timeout: 2000 })
    label = short.code === 0 ? short.out.trim() : 'detached'
  }

  const status = await run('git', ['-C', path, 'status', '--porcelain', '--untracked-files=no'], {
    timeout: 3000,
  })

  return {
    branch: label || 'detached',
    dirty: status.code === 0 ? status.out.trim().length > 0 : null,
  }
}

export function launchDetached(bin, args, { env, cwd } = {}) {
  return new Promise((resolvePromise) => {
    let settled = false
    const finish = (result) => {
      if (settled) return
      settled = true
      resolvePromise(result)
    }

    let child
    try {
      child = spawn(bin, args, { detached: true, stdio: 'ignore', env, cwd })
    } catch (error) {
      finish({ ok: false, error: error.message })
      return
    }

    child.once('error', (error) => finish({ ok: false, error: error.message }))
    child.once('exit', (code, signal) => finish({ ok: code === 0 || signal != null, code }))
    // GUI apps keep running, so there is no exit to wait for. Give the spawn a
    // moment to report ENOENT, then treat the launch as accepted.
    const timer = setTimeout(() => finish({ ok: true, detached: true }), 800)
    timer.unref?.()
    child.unref()
  })
}

async function pool(items, limit, fn) {
  const results = new Array(items.length)
  let cursor = 0
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    for (;;) {
      const index = cursor
      cursor += 1
      if (index >= items.length) return
      results[index] = await fn(items[index], index)
    }
  })
  await Promise.all(workers)
  return results
}

// ---------- feature ----------

export function createProjects({
  home = HOME,
  configFile = PROJECTS_CONFIG_FILE,
  env = process.env,
  logDir = null,
  cacheMs = 5000,
  now = Date.now,
  exec = execFileText,
  probe = probeTcp,
  launch = launchDetached,
  pick = pickFolderWithDialog,
  rootBudgetMs = ROOT_BUDGET_MS,
  concurrency = GIT_CONCURRENCY,
} = {}) {
  if (logDir) mkdirSync(logDir, { recursive: true })
  const logPath = logDir ? join(logDir, 'projects.log') : null
  let cache = null
  let inflight = null
  let picking = false

  function note(message) {
    if (!logPath) return
    try {
      appendFileSync(logPath, `${new Date(now()).toISOString()} ${message}\n`)
    } catch {
      // logging must never break an open
    }
  }

  async function describeRoot(root) {
    let path = root.path
    try {
      path = await realpath(root.path)
    } catch {
      // keep the configured path; `exists` reports the problem
    }
    return { ...root, path, exists: isDirectory(path) }
  }

  async function build() {
    const registry = loadRegistry({ configFile, home })
    const [roots, includes] = await Promise.all([
      Promise.all(registry.roots.map(describeRoot)),
      Promise.all(registry.includes.map(describeRoot)),
    ])

    const started = now()
    const deadline = started + rootBudgetMs
    const scanOptions = {
      markers: registry.markers,
      depth: registry.depth,
      ignores: registry.ignores,
      deadline,
      now,
    }

    const scanned = await Promise.all(
      roots.filter((root) => root.exists).map((root) => scanRoot(root.path, scanOptions)),
    )

    const errors = []
    if (registry.error) errors.push({ path: configFile, message: registry.error })
    for (const root of roots) {
      if (!root.exists) errors.push({ rootId: root.path, rootLabel: root.label, path: root.path, message: 'folder not found' })
    }

    let truncated = false
    const found = []
    roots
      .filter((root) => root.exists)
      .forEach((root, index) => {
        const scan = scanned[index]
        truncated ||= scan.truncated
        for (const error of scan.errors) {
          errors.push({ rootId: root.path, rootLabel: root.label, ...error })
        }
        for (const project of scan.projects) {
          const path = realPath(project.path)
          found.push({
            ...project,
            path,
            rootId: root.path,
            rootLabel: root.label,
            rootPath: root.path,
            included: false,
          })
        }
      })

    // Explicit includes survive even when nothing under a root matched, and
    // they are never deduped against a root project (the reader asked for it).
    for (const include of includes) {
      if (!include.exists) {
        errors.push({ path: include.path, message: 'folder not found (include)' })
        continue
      }
      let entries = []
      try {
        entries = await readdir(include.path, { withFileTypes: true })
      } catch (error) {
        errors.push({ path: include.path, message: error?.code ?? 'unreadable' })
      }
      found.push({
        path: include.path,
        markers: matchMarkers(entries, registry.markers, { strength: 'strong' }),
        weak: matchMarkers(entries, registry.markers, { strength: 'weak' }),
        rootId: null,
        rootLabel: include.label,
        rootPath: include.path,
        included: true,
      })
    }

    const seen = new Set()
    const unique = []
    for (const project of found) {
      if (seen.has(project.path)) continue
      seen.add(project.path)
      unique.push(project)
    }

    if (unique.length > MAX_PROJECTS) {
      unique.length = MAX_PROJECTS
      truncated = true
    }

    const [projects, openers] = await Promise.all([
      pool(unique, concurrency, async (project) => {
        const [git, statResult] = await Promise.all([
          project.markers.includes('git') ? gitInfo(exec, project.path) : Promise.resolve(null),
          stat(project.path).catch(() => null),
        ])
        const markers = [...project.markers, ...project.weak]
        return {
          id: projectId(project.path),
          name: basename(project.path),
          path: project.path,
          relPath: relative(project.rootPath, project.path) || '.',
          rootId: project.rootId,
          rootLabel: project.rootLabel,
          included: project.included,
          markers: project.markers,
          weak: project.weak,
          openers: rankOpeners(markers, registry.markers, registry.openers),
          git,
          modifiedAt: statResult?.mtimeMs ?? null,
          rootPath: project.rootPath,
        }
      }),
      describeOpeners(registry.openers, { home, env, probe }),
    ])

    projects.sort((a, b) => a.name.localeCompare(b.name) || a.path.localeCompare(b.path))

    return {
      at: now(),
      source: registry.source,
      configPath: configFile,
      configLabel: displayPath(configFile, home),
      depth: registry.depth,
      roots: roots.map((root) => ({ path: root.path, label: root.label, exists: root.exists })),
      includes: includes.map((include) => ({
        path: include.path,
        label: include.label,
        exists: include.exists,
      })),
      markers: registry.markers.map(({ id, label, kind, color, strength, names }) => ({
        id,
        label,
        kind,
        color,
        strength,
        names,
      })),
      openers,
      projects,
      errors,
      truncated,
    }
  }

  async function snapshot({ fresh = false } = {}) {
    if (!fresh && cache && now() - cache.at < cacheMs) return cache.value
    if (!inflight) {
      inflight = build()
        .then((value) => {
          cache = { at: now(), value }
          return value
        })
        .finally(() => {
          inflight = null
        })
    }
    return inflight
  }

  async function openMany(projectRef, openerRef) {
    if (typeof projectRef !== 'string' || !projectRef) throw new HttpError(400, 'Missing project id')
    if (typeof openerRef !== 'string' || !openerRef) throw new HttpError(400, 'Missing opener id')

    let view = await snapshot()
    let project = view.projects.find((entry) => entry.id === projectRef)
    if (!project) {
      view = await snapshot({ fresh: true })
      project = view.projects.find((entry) => entry.id === projectRef)
    }
    if (!project) throw new HttpError(404, 'Unknown project — refresh the list and try again')

    const openerView = view.openers.find((entry) => entry.id === openerRef)
    if (!openerView) throw new HttpError(404, 'Unknown opener')
    if (!openerView.available) {
      throw new HttpError(409, `${openerView.label} is unavailable: ${openerView.reason}`)
    }

    const registry = loadRegistry({ configFile, home })
    const opener = registry.openers.find((entry) => entry.id === openerRef)
    if (!opener) throw new HttpError(404, 'Unknown opener')

    // The client never sends a path: the server looks it up in its own scan,
    // resolves it again, and refuses anything that left its root meanwhile.
    const target = realPath(project.path)
    const allowed = project.included || isInside(target, project.rootPath)
    if (!allowed) throw new HttpError(403, 'Project path escaped its root')
    if (!isDirectory(target)) throw new HttpError(404, `${project.name} no longer exists`)

    if (opener.handler === 'openchamber') {
      const port = openChamberPort(home)
      if (!port) throw new HttpError(409, 'OpenChamber settings/port not found')
      let response
      try {
        response = await fetch(`http://127.0.0.1:${port}/api/openchamber/control`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ action: 'session.create', input: { directory: target } }),
          signal: AbortSignal.timeout(8000),
        })
      } catch {
        throw new HttpError(409, `OpenChamber is not reachable on port ${port}`)
      }
      const body = await response.json().catch(() => null)
      if (!response.ok) {
        throw new HttpError(502, body?.error ?? `OpenChamber refused the session (HTTP ${response.status})`)
      }
      note(`open ${opener.id} ${target} :: session ${body?.sessionId ?? '(none)'}`)
      return {
        ok: true,
        project: publicProject(project),
        opener: openerView,
        sessionId: body?.sessionId ?? null,
      }
    }

    const availability = openerAvailability(opener, { home, env })
    if (!availability.available) throw new HttpError(409, `${opener.label} is unavailable: ${availability.reason}`)

    const bin = availability.bin ?? opener.bin
    if (!bin) throw new HttpError(500, `${opener.label} has no command configured`)
    const args = (opener.args ?? []).map((arg) => arg.split('{path}').join(target))

    const outcome = await launch(bin, args, { env, cwd: home })
    const command = [bin, ...args].join(' ')
    if (!outcome.ok) {
      note(`open ${opener.id} ${target} failed: ${outcome.error ?? outcome.code}`)
      throw new HttpError(500, outcome.error ?? `${opener.label} failed (${outcome.code})`)
    }

    note(`open ${opener.id} ${target} :: ${command}`)
    return { ok: true, project: publicProject(project), opener: openerView, command }
  }

  function readConfigView() {
    return configState({ configFile, home })
  }

  // One writer, three callers: the form (a complete effective config), the raw
  // editor (verbatim text), and reset. All of them compare the hash first so a
  // hand edit made in another editor is never silently overwritten.
  async function saveConfigEntry(payload = {}) {
    const current = readConfigFile(configFile)
    const currentHash = current.exists ? hashConfig(current.text) : null

    if (!payload.force && payload.ifHash !== undefined) {
      const expected = payload.ifHash ?? null
      if (expected !== currentHash) {
        throw new HttpError(409, 'projects.json changed on disk since it was loaded', {
          hash: currentHash,
          text: current.text,
        })
      }
    }

    let nextText
    if (payload.config && typeof payload.config === 'object') {
      const check = validateForm(payload.config, { home })
      if (check.errors.length) throw new HttpError(400, 'The config has errors', check)

      let existingRaw = null
      if (current.exists) {
        try {
          existingRaw = JSON.parse(current.text)
        } catch {
          throw new HttpError(
            409,
            'projects.json is not valid JSON; fix it in the JSON editor before saving the form',
          )
        }
      }
      nextText = `${JSON.stringify(serializeForm(payload.config, existingRaw, { home }), null, 2)}\n`
    } else if (typeof payload.text === 'string') {
      let raw
      try {
        raw = JSON.parse(payload.text)
      } catch (error) {
        throw new HttpError(400, 'Invalid JSON', {
          errors: [{ field: 'text', message: error.message }],
          warnings: [],
        })
      }
      const check = validateRawConfig(raw, { home })
      if (check.errors.length) throw new HttpError(400, 'The config has errors', check)
      nextText = payload.text.trim() ? `${payload.text.replace(/\s+$/, '')}\n` : '{}\n'
    } else {
      throw new HttpError(400, 'Send config or text')
    }

    writeConfigFile(configFile, nextText)
    cache = null
    note(`config saved (${nextText.length} bytes)`)
    return readConfigView()
  }

  // Dry-run for the JSON editor's Check button.
  async function validateConfigEntry(payload = {}) {
    if (typeof payload.text === 'string') {
      let raw
      try {
        raw = JSON.parse(payload.text)
      } catch (error) {
        return { errors: [{ field: 'text', message: error.message }], warnings: [] }
      }
      return validateRawConfig(raw, { home })
    }
    if (payload.config && typeof payload.config === 'object') {
      return validateForm(payload.config, { home })
    }
    return { errors: [{ field: 'config', message: 'Send config or text' }], warnings: [] }
  }

  async function resetConfigEntry() {
    if (existsSync(configFile)) {
      try {
        copyFileSync(configFile, `${configFile}.bak`)
      } catch {
        // the reset still proceeds without a backup
      }
      unlinkSync(configFile)
    }
    cache = null
    note('config reset to defaults')
    return readConfigView()
  }

  async function pickFolder({ defaultPath } = {}) {
    if (picking) throw new HttpError(429, 'A folder dialog is already open')
    picking = true
    try {
      const result = await pick({
        defaultPath:
          typeof defaultPath === 'string' && defaultPath.trim()
            ? expandHome(defaultPath.trim(), home)
            : undefined,
        home,
      })
      if (result.timedOut) throw new HttpError(504, 'The folder dialog did not close in time')
      if (result.code !== 0) {
        if (/-128|cancel/i.test(result.err)) {
          throw new HttpError(409, 'Folder picking was cancelled')
        }
        throw new HttpError(500, result.err.trim().split('\n')[0] || 'The folder dialog failed')
      }
      const chosen = result.out.trim()
      if (!chosen) throw new HttpError(500, 'The folder dialog returned no path')
      const abs = realPath(chosen)
      if (!isDirectory(abs)) throw new HttpError(400, 'That is not a folder')
      return { path: abs, name: basename(abs) }
    } finally {
      picking = false
    }
  }

  return {
    snapshot,
    open: openMany,
    readConfig: async () => readConfigView(),
    saveConfig: saveConfigEntry,
    validateConfig: validateConfigEntry,
    resetConfig: resetConfigEntry,
    pickFolder,
    findProject: async (id) => (await snapshot()).projects.find((entry) => entry.id === id) ?? null,
  }
}

function publicProject(project) {
  return {
    id: project.id,
    name: project.name,
    path: project.path,
    relPath: project.relPath,
    markers: project.markers,
  }
}
