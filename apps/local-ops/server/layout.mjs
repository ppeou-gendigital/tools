import { readFileSync, realpathSync, statSync } from 'node:fs'
import { basename, isAbsolute, join } from 'node:path'
import { HOME, ROOT } from './config.mjs'
import { DEFAULT_OPENERS } from './projectRegistry.mjs'
import { projectId } from './projects.mjs'

// The board's composition is authored, not inferred: lanes are columns in the
// order written here, each holding group ids or bare tile refs. This module is
// the only place that knows how a ref like `service/aem-author:log` turns into
// a tile, so the client never has to guess. See docs/metro.md §5.
export const LAYOUT_FILE = process.env.LAYOUT_FILE ?? join(ROOT, 'server', 'layout.json')

// A service's standard six faces, in the order they appear on the board. A ref
// without `:faces` means all of them; `:log` takes just one.
export const SERVICE_FACES = ['status', 'start', 'stop', 'restart', 'open', 'log']

const FACE_SIZE = {
  status: '2x2',
  start: '1x1',
  stop: '1x1',
  restart: '1x1',
  open: '1x1',
  log: '4x2',
}

const FACE_LABEL = {
  status: null,
  start: 'Start',
  stop: 'Stop',
  restart: 'Restart',
  open: 'Open',
  log: 'Log',
}

// Verb faces map to the service op the drawer already exposes; `open` is a link
// and `status`/`log` are read-only, so they carry no op.
const FACE_OP = { start: 'start', stop: 'stop', restart: 'restart' }

const TILE_SIZE = { launcher: '1x1', action: '4x2' }

// Every project tile is filed under one type, whatever the folder or the app
// it opens in.
const PROJECT_CATEGORY = 'Projects'

function warning(code, message, extra = {}) {
  return { code, message, ...extra }
}

function isObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function names(value) {
  return typeof value === 'string' && value.trim() ? value.trim() : null
}

// `service/aem-author` or `service/aem-author:log,status`; the face list keeps
// its written order so a group can put log first if that is what you want.
function parseRef(ref) {
  const [target, faceList] = String(ref).split(':', 2)
  const [kind, ...rest] = target.split('/')
  const id = rest.join('/')
  return { kind, id, faces: faceList ? faceList.split(',').map((face) => face.trim()) : null }
}

function serviceTiles(service, faces, warn, laneId) {
  const wanted = faces ?? SERVICE_FACES
  const tiles = []
  const seen = new Set()

  for (const face of wanted) {
    if (!SERVICE_FACES.includes(face)) {
      warn('unknown-face', `Unknown face "${face}" on service/${service.id}`, { lane: laneId })
      continue
    }
    if (seen.has(face)) continue
    seen.add(face)
    tiles.push({
      ref: `service/${service.id}:${face}`,
      kind: 'service',
      id: service.id,
      face,
      op: FACE_OP[face] ?? null,
      size: FACE_SIZE[face],
      label: FACE_LABEL[face] ?? service.label,
      category: service.category ?? 'Other',
    })
  }

  return tiles
}

// A project ref names a folder, not a scan entry: `~/codes/app` or an absolute
// path. That keeps the board honest without running the project scan (which
// shells out per project) on every /api/state.
function projectPath(target, home) {
  const value = target.trim()
  if (value === '~') return home
  if (value.startsWith('~/')) return join(home, value.slice(2))
  if (value.startsWith('~')) return null
  return isAbsolute(value) ? value : null
}

// `project/<folder>:<opener>` — the face is the app the tile opens the folder
// in, so the descriptor carries everything the client needs to make the call.
function projectTiles(target, openerId, options, warn, laneId) {
  const authored = typeof target === 'string' ? target.trim() : ''
  const expanded = authored ? projectPath(authored, options.home) : null

  if (!expanded) {
    warn(
      'bad-tile',
      `A project ref needs an absolute folder or one starting with ~, got "${target}"`,
      { lane: laneId },
    )
    return []
  }

  if (!openerId) {
    warn('bad-tile', `Project ref "${authored}" needs an opener: project/${authored}:paseo`, {
      lane: laneId,
    })
    return []
  }

  const opener = options.openers.find((entry) => entry.id === openerId)
  if (!opener) {
    warn('unknown-opener', `Unknown opener "${openerId}" on project/${authored}`, {
      lane: laneId,
    })
    return []
  }

  // The scan hashes the real path into the project id, so the board derives the
  // same id from the same folder instead of looking it up in a scan.
  let path
  try {
    path = realpathSync.native(expanded)
  } catch {
    warn('unknown-project', `Project folder not found: ${expanded}`, { lane: laneId })
    return []
  }

  if (!statSync(path).isDirectory()) {
    warn('bad-tile', `Project ref "${authored}" is not a folder`, { lane: laneId })
    return []
  }

  return [
    {
      ref: `project/${authored}:${openerId}`,
      kind: 'project',
      id: projectId(path),
      path,
      opener: opener.id,
      openerLabel: opener.label,
      size: '2x2',
      label: basename(path),
      category: PROJECT_CATEGORY,
    },
  ]
}

// Resolve a single tile ref to a descriptor the client can render without any
// knowledge of what services, browsers or jobs exist. Returns null (and warns)
// for a ref that names nothing.
function resolveTile(ref, registry, warn, laneId, options) {
  if (typeof ref !== 'string' || !ref) {
    warn('bad-tile', 'A tile ref must be a non-empty string', { lane: laneId })
    return null
  }

  const { kind, id, faces } = parseRef(ref)

  if (kind === 'service') {
    const service = registry.services.find((entry) => entry.id === id)
    if (!service) {
      warn('unknown-tile', `Unknown service "${id}"`, { lane: laneId, ref })
      return null
    }
    // A single service ref yields several tiles; the caller flattens this.
    return { multi: serviceTiles(service, faces, warn, laneId) }
  }

  // A project's face names its opener. More than one is a typo, not a list.
  if (kind === 'project') {
    const [openerId, ...extra] = faces ?? []
    if (extra.length) {
      warn('bad-tile', `A project ref takes one opener, not "${faces.join(',')}"`, {
        lane: laneId,
        ref,
      })
      return null
    }
    const tiles = projectTiles(id, openerId, options, warn, laneId)
    return tiles.length ? { multi: tiles } : null
  }

  if (kind === 'launcher' || kind === 'action') {

    const list = kind === 'launcher' ? registry.launchers : registry.actions
    const entry = list.find((item) => item.id === id)
    if (!entry) {
      warn('unknown-tile', `Unknown ${kind} "${id}"`, { lane: laneId, ref })
      return null
    }
    return {
      multi: [
        {
          ref: `${kind}/${id}`,
          kind,
          id,
          op: null,
          size: TILE_SIZE[kind],
          label: entry.label,
          category: entry.category ?? 'Other',
        },
      ],
    }
  }

  warn('bad-tile', `Unrecognised tile ref "${ref}"`, { lane: laneId, ref })
  return null
}

function resolveGroup(id, group, registry, warn, options) {
  if (!isObject(group) || !Array.isArray(group.tiles)) {
    warn('bad-group', `Group "${id}" needs a tiles array`, { group: id })
    return null
  }

  const tiles = []
  for (const ref of group.tiles) {
    const resolved = resolveTile(ref, registry, warn, null, options)
    if (!resolved) continue
    for (const tile of resolved.multi) {
      // A repeated face in one group would render twice and share one drawer.
      if (tiles.some((existing) => existing.ref === tile.ref)) continue
      tiles.push(tile)
    }
  }

  // An unnamed group still owns its block and its gaps; it just prints no head.
  return { id, name: names(group.name), tiles }
}

export function resolveLayout(raw, registry, options = {}) {
  const warnings = []
  const warn = (code, message, extra) => warnings.push(warning(code, message, extra))

  // `~` and the opener list come from the caller: the server passes the openers
  // it loaded from projects.json, tests pass a temporary home.
  const settings = {
    home: options.home ?? HOME,
    openers: options.openers ?? registry.openers ?? DEFAULT_OPENERS,
  }

  if (!isObject(raw)) {
    return { lanes: [], warnings: [warning('bad-layout', 'The layout file must contain an object')] }
  }

  const groupDefs = isObject(raw.groups) ? raw.groups : {}
  const groups = new Map()
  for (const [id, definition] of Object.entries(groupDefs)) {
    const group = resolveGroup(id, definition, registry, warn, settings)
    if (group) groups.set(id, group)
  }

  const lanes = []
  const seenLanes = new Set()
  const laneDefs = Array.isArray(raw.lanes) ? raw.lanes : []

  for (const definition of laneDefs) {
    if (!isObject(definition)) {
      warn('bad-lane', 'Each lane must be an object')
      continue
    }

    const id = names(definition.id)
    if (!id) {
      warn('bad-lane', 'Each lane needs an id')
      continue
    }
    if (seenLanes.has(id)) {
      warn('duplicate-lane', `Lane "${id}" is declared more than once`, { lane: id })
      continue
    }
    seenLanes.add(id)

    const items = []
    const laneItems = Array.isArray(definition.items) ? definition.items : []

    for (const item of laneItems) {
      // A string is a group id; `{ tile }` puts a single tile in the lane with
      // no group around it.
      if (typeof item === 'string') {
        const group = groups.get(item)
        if (!group) {
          warn('unknown-group', `Unknown group "${item}"`, { lane: id })
          continue
        }
        if (items.some((existing) => existing.kind === 'group' && existing.id === item)) {
          warn('duplicate-item', `Group "${item}" is listed twice in lane "${id}"`, { lane: id })
          continue
        }
        items.push({ kind: 'group', ...group })
        continue
      }

      if (isObject(item) && typeof item.tile === 'string') {
        const resolved = resolveTile(item.tile, registry, warn, id, settings)
        if (!resolved) continue
        items.push({ kind: 'tile', tiles: resolved.multi })
        continue
      }

      warn('bad-item', `Lane "${id}" has an item that is neither a group id nor { tile }`, {
        lane: id,
      })
    }

    lanes.push({ id, name: names(definition.name), items })
  }

  return { lanes, warnings }
}

// Every configured thing gets a board even before anyone writes a layout file:
// services first, then browsers, then jobs — one lane each, in declaration
// order. This is what the dashboard showed before composition was authored.
export function defaultLayout(registry) {
  const groups = {}
  const lanes = []

  for (const service of registry.services) {
    const id = `service-${service.id}`
    groups[id] = { name: service.label, tiles: [`service/${service.id}`] }
    lanes.push({ id, items: [id] })
  }

  if (registry.launchers.length) {
    groups.browsers = {
      name: 'Browsers',
      tiles: registry.launchers.map((launcher) => `launcher/${launcher.id}`),
    }
    lanes.push({ id: 'browsers', items: ['browsers'] })
  }

  if (registry.actions.length) {
    groups.jobs = {
      name: 'Jobs',
      tiles: registry.actions.map((action) => `action/${action.id}`),
    }
    lanes.push({ id: 'jobs', items: ['jobs'] })
  }

  return { lanes, groups }
}

// Read fresh on every call: the file is small and an edit should show up on the
// next refresh, the same way projects.json behaves.
export function readLayoutFile(file = LAYOUT_FILE) {
  try {
    return { raw: JSON.parse(readFileSync(file, 'utf8')) }
  } catch (error) {
    if (error.code === 'ENOENT') {
      return { raw: null, missing: true }
    }
    return { raw: null, error: error.message }
  }
}

export function loadLayout(registry, { file = LAYOUT_FILE, ...options } = {}) {
  const { raw, missing, error } = readLayoutFile(file)

  if (raw) {
    return { ...resolveLayout(raw, registry, options), source: 'file' }
  }

  const resolved = resolveLayout(defaultLayout(registry), registry, options)
  const reason = missing
    ? `No layout file at ${file}; using the default board`
    : `Could not read ${file} (${error}); using the default board`

  return {
    ...resolved,
    source: 'default',
    warnings: [warning(missing ? 'missing-layout' : 'bad-layout', reason), ...resolved.warnings],
  }
}
