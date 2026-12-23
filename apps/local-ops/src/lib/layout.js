// The server resolves server/layout.json into lanes of tiles; this module only
// normalises that payload for rendering, applies the type filter, and looks up
// the live state a tile points at. It deliberately knows nothing about sizes or
// geometry — that is the packer's job.

const FALLBACK = 'Other'

// Old payloads, tests and the popup's mock data have no layout: derive the
// traditional board (one lane per service, then browsers, then jobs) so nothing
// renders empty just because the server is older than the extension.
function defaultLanes(state) {
  const lanes = []

  for (const service of state?.services ?? []) {
    lanes.push({
      id: `service-${service.id}`,
      name: service.label,
      items: [
        {
          kind: 'group',
          id: `service-${service.id}`,
          name: service.label,
          tiles: serviceFaces(service),
        },
      ],
    })
  }

  if (state?.launchers?.length) {
    lanes.push({
      id: 'browsers',
      name: 'Browsers',
      items: [
        {
          kind: 'group',
          id: 'browsers',
          name: 'Browsers',
          tiles: state.launchers.map((launcher) => ({
            ref: `launcher/${launcher.id}`,
            kind: 'launcher',
            id: launcher.id,
            size: '1x1',
            label: launcher.label,
            category: launcher.category ?? FALLBACK,
          })),
        },
      ],
    })
  }

  if (state?.actions?.length) {
    lanes.push({
      id: 'jobs',
      name: 'Jobs',
      items: [
        {
          kind: 'group',
          id: 'jobs',
          name: 'Jobs',
          tiles: state.actions.map((action) => ({
            ref: `action/${action.id}`,
            kind: 'action',
            id: action.id,
            size: '4x2',
            label: action.label,
            category: action.category ?? FALLBACK,
          })),
        },
      ],
    })
  }

  return lanes
}

function serviceFaces(service) {
  const face = (name, size, label, op) => ({
    ref: `service/${service.id}:${name}`,
    kind: 'service',
    id: service.id,
    face: name,
    op: op ?? null,
    size,
    label: label ?? service.label,
    category: service.category ?? FALLBACK,
  })

  return [
    face('status', '2x2', service.label),
    face('start', '1x1', 'Start', 'start'),
    face('stop', '1x1', 'Stop', 'stop'),
    face('restart', '1x1', 'Restart', 'restart'),
    face('open', '1x1', 'Open'),
    face('log', '4x2', 'Log'),
  ]
}

// Always return the same shape, whether the layout came from the server or was
// derived here, so every caller can read `.lanes` without a guard.
export function layoutFromState(state) {
  const layout = state?.layout
  return {
    lanes: Array.isArray(layout?.lanes) ? layout.lanes : defaultLanes(state),
    warnings: layout?.warnings ?? [],
    source: layout?.source ?? 'derived',
  }
}

export function tilesOf(lane) {
  const tiles = []
  for (const item of lane?.items ?? []) {
    for (const tile of item.tiles ?? []) tiles.push(tile)
  }
  return tiles
}

// Declaration order, de-duplicated: the type filter offers only what the board
// actually shows, not every category actions.mjs happens to declare.
export function layoutCategories(lanes) {
  const found = []
  for (const lane of lanes ?? []) {
    for (const tile of tilesOf(lane)) {
      const category = tile.category ?? FALLBACK
      if (!found.includes(category)) found.push(category)
    }
  }
  return found
}

// The filter hides tiles, never rearranges what survives: a group keeps the
// tiles whose category is selected, and a lane or group with nothing left is
// dropped. It never rewrites the authored layout.
export function filterLayout(lanes, selected) {
  const active = Array.isArray(selected) ? selected : []
  const keep = (tile) => !active.length || active.includes(tile.category ?? FALLBACK)

  const filtered = []
  for (const lane of lanes ?? []) {
    const items = []
    for (const item of lane.items ?? []) {
      if (item.kind === 'tile') {
        if (item.tiles?.some(keep)) items.push({ ...item, tiles: item.tiles.filter(keep) })
        continue
      }
      const tiles = (item.tiles ?? []).filter(keep)
      if (tiles.length) items.push({ ...item, tiles })
    }
    if (items.length) filtered.push({ ...lane, items })
  }

  const total = (lanes ?? []).reduce((sum, lane) => sum + tilesOf(lane).length, 0)
  const shown = filtered.reduce((sum, lane) => sum + tilesOf(lane).length, 0)

  return {
    lanes: filtered,
    total,
    shown,
    empty: Boolean(active.length) && shown === 0,
  }
}

// MetroTile's size words, from the footprint the server sent. xs is icon-only:
// a tile that needs to show state cannot take it. There is no 4×4 tile
// component yet, so that footprint has no word here.
export function tileSize(size) {
  return { xs: 'xs', '1x1': 'small', '2x2': 'medium', '4x2': 'wide' }[size] ?? 'small'
}

// The live record a tile points at. A tile can outlive its record for a moment
// (a service removed from actions.mjs while the board is open), so returns null
// rather than throwing.
export function entityFor(state, tile) {
  if (!tile) return null
  if (tile.kind === 'service') return state?.services?.find((entry) => entry.id === tile.id) ?? null
  if (tile.kind === 'launcher') return state?.launchers?.find((entry) => entry.id === tile.id) ?? null
  if (tile.kind === 'action') return state?.actions?.find((entry) => entry.id === tile.id) ?? null
  // A project tile carries its own descriptor: the folder and the opener are in
  // the layout, not in the live state.
  if (tile.kind === 'project') return tile
  return null
}

// A lane is only worth its own head line when something in it is named; unnamed
// lanes still get the space so rows stay aligned across the board.
export function laneHeadVisible(lanes) {
  return (lanes ?? []).some((lane) => Boolean(lane.name))
}
