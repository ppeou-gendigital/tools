// Board geometry and packing, kept out of React so the hard parts (stepped
// unit, height-derived rows, closed groups, continuation heads) are testable.
//
// Vocabulary follows docs/metro.md: a lane is an authored track of closed
// groups and bare tiles, one 4-unit column wide until its items run out of
// rows; then it continues into further columns. A group is closed: nothing but
// its own tiles may sit inside its block.

export const LANE_TIERS = [
  { min: 2400, lanes: 5 },
  { min: 1680, lanes: 4 },
  { min: 1024, lanes: 3 },
  { min: 700, lanes: 2 },
  { min: 0, lanes: 1 },
]

// Whole lanes plus a 10% peek of the next one.
export const LANE_PEEK = 0.1

// The 8.1 footprints, measured in half-unit cells: the fragment grid is eight
// half tracks wide, so a small tile is 2×2 cells and an xs tile is one cell —
// four xs tiles fill one small tile exactly.
export const FOOTPRINTS = {
  xs: { w: 1, h: 1 },
  '1x1': { w: 2, h: 2 },
  '2x2': { w: 4, h: 4 },
  '4x2': { w: 8, h: 4 },
  '4x4': { w: 8, h: 8 },
}

// Half cells across a lane column. `maxRows` stays in whole units; the packer
// and the renderer work in half cells.
export const COLUMNS = 8

export const MIN_UNIT = 56
export const MAX_UNIT = 104

// Board preferences live with the other saved settings, not in the layout file:
// they are how this window draws the board, not what the board contains.
export const BOARD_PREFS_KEY = 'ops.board'
export const BOARD_PREFS = { unitMode: 'auto', unit: 80, laneGap: 'auto', heads: 'full' }
export const AUTO_MIN = 64
// The largest unit auto ever picks. Manual goes to MAX_UNIT; auto stops here so
// the board never overgrows a laptop window.
export const AUTO_MAX = 80
// Room below the last row for the job strip and the edge fade.
const PAN_FOOT = 36

export function tierFor(width) {
  return LANE_TIERS.find((tier) => width >= tier.min) ?? LANE_TIERS[LANE_TIERS.length - 1]
}

// The comfortable unit for the viewport, before any step-down: whichever axis
// is tighter, rounded to a multiple of 8 and clamped to 64–80.
export function autoUnit(width, height) {
  const raw = Math.min(width / 16, height / 11)
  const stepped = Math.round(raw / 8) * 8
  return Math.min(AUTO_MAX, Math.max(AUTO_MIN, stepped))
}

export function laneGapRatio(width, ratio = 'auto') {
  if (ratio !== 'auto') return Number(ratio)
  return width < 1200 ? 0.5 : 1
}

// The largest footprint a tile may take when the column is short: 4×4 demotes
// through 2×2 to 1×1, a 4×2 needs two rows, and a 2×2 needs two rows. `maxRows`
// counts whole units, so the half-cell heights are compared against twice it.
export function fitFootprint(size, maxRows) {
  const foot = FOOTPRINTS[size] ?? FOOTPRINTS['1x1']
  if (foot.h <= maxRows * 2) return size
  if (size === '4x4') return maxRows >= 2 ? '2x2' : '1x1'
  return '1x1'
}

export function measureBoard({
  viewportWidth,
  viewportHeight,
  panWidth,
  panHeight,
  unitMode = 'auto',
  unit = AUTO_MAX,
  laneGap = 'auto',
  laneHeads = false,
  laneHeadHeight = null,
}) {
  const width = viewportWidth || panWidth || 0
  const tier = tierFor(width)
  const ratio = laneGapRatio(width, laneGap)
  const available = Math.max((panWidth || width) - 4, 240)

  // Auto starts at the comfortable unit and steps down 4px at a time only when
  // the tier's whole-lane floor would be cut. It never steps up.
  let u = unitMode === 'auto' ? autoUnit(width, viewportHeight || 800) : Number(unit) || AUTO_MAX
  if (unitMode === 'auto') {
    while (u > AUTO_MIN) {
      const gap = Math.round(u / 8)
      const gapPx = Math.round(u * ratio)
      const laneW = 4 * u + 3 * gap
      if (tier.lanes * laneW + tier.lanes * gapPx + LANE_PEEK * laneW <= available) break
      u -= 4
    }
  }
  u = Math.min(MAX_UNIT, Math.max(MIN_UNIT, u))

  const gap = Math.round(u / 8)
  const laneGapPx = Math.round(u * ratio)
  const laneWidth = 4 * u + 3 * gap
  const step = laneWidth + laneGapPx

  const whole = Math.max(1, Math.floor((available + laneGapPx) / step))
  const part = Math.min(1, Math.max(0, (available - whole * step) / laneWidth))

  const headHeight = u * 0.345
  // A named lane prints one line above its columns; unnamed lanes do not, but
  // the whole board reserves it as soon as any lane is named so the first row
  // of every lane starts at the same height.
  const laneHead = laneHeadHeight ?? (laneHeads ? u * 0.3 : 0)
  const maxRows = Math.max(
    1,
    Math.floor((Math.max(panHeight - PAN_FOOT - laneHead, u) - headHeight + gap) / (u + gap)),
  )

  return {
    u,
    gap,
    laneGap: laneGapPx,
    laneWidth,
    headHeight,
    groupGap: Math.round(u / 2),
    laneHeadHeight: laneHead,
    maxRows,
    // `target` is the contract (whole lanes + a peek); `visible` is measured
    // from the rendered board by the hook and can only be checked there.
    target: tier.lanes + LANE_PEEK,
    tier: tier.lanes,
    estimate: whole + part,
  }
}

export function gridWidth(tiles, gap) {
  return 4 * tiles + 3 * gap
}

function heightOfRows(rows, geom) {
  // `rows` counts half cells; one unit is two of them, and the gap sits between
  // units, not between halves.
  const units = rows / 2
  return units * geom.u + (units - 1) * geom.gap
}

// First-fit inside one 4-unit column (eight half cells), whole tiles only,
// never reordered. A tile with no room opens a new column: that is how a group
// wider than one column continues, and why a group's columns are consecutive.
export function packTiles(tiles, geom) {
  const parts = []
  let cells = null
  let placed = null

  function open() {
    cells = Array.from({ length: geom.maxRows * 2 }, () => Array(COLUMNS).fill(false))
    placed = []
    parts.push(placed)
  }

  function free(r, x, w, h) {
    for (let dy = 0; dy < h; dy += 1) {
      for (let dx = 0; dx < w; dx += 1) {
        if (cells[r + dy][x + dx]) return false
      }
    }
    return true
  }

  open()

  for (const tile of tiles) {
    const size = fitFootprint(tile.size, geom.maxRows)
    const { w, h } = FOOTPRINTS[size]
    let spot = null

    for (let r = 0; r <= geom.maxRows * 2 - h && !spot; r += 1) {
      for (let x = 0; x <= COLUMNS - w; x += 1) {
        if (free(r, x, w, h)) {
          spot = { r, x }
          break
        }
      }
    }

    if (!spot) {
      open()
      spot = { r: 0, x: 0 }
    }

    for (let dy = 0; dy < h; dy += 1) {
      for (let dx = 0; dx < w; dx += 1) cells[spot.r + dy][spot.x + dx] = true
    }

    placed.push({ ...tile, size, w, h, r: spot.r, x: spot.x })
  }

  return parts.filter((part) => part.length > 0)
}

function rowsOfPart(part) {
  return part.reduce((rows, tile) => Math.max(rows, tile.r + tile.h), 0)
}

// A lane's column budget: as many rows as the pan allows, plus one head when
// the lane has a named group (an unnamed group prints nothing and gets no head
// allowance).
function columnBudget(geom, hasNamedGroup) {
  return heightOfRows(geom.maxRows * 2, geom) + (hasNamedGroup ? geom.headHeight : 0)
}

// Pack one lane's authored items, in order, into columns of stacked fragments.
// A group opens a new lane column when the current one has no room left; a
// group too tall for a column continues in the next one, head repeated.
export function packLane(lane, geom) {
  const items = (lane.items ?? []).filter((item) => (item.tiles ?? []).length > 0)
  // Whether the *board* prints group heads, not just this lane: a lane whose
  // groups are all unnamed still holds the line, so lane tiles share a baseline.
  const hasNamedGroup =
    geom.groupHeads ?? items.some((item) => item.kind === 'group' && item.name)
  const budget = columnBudget(geom, hasNamedGroup)

  const columns = []
  let column = null

  function openColumn() {
    column = { fragments: [], height: 0 }
    columns.push(column)
  }

  for (const item of items) {
    const parts = packTiles(item.tiles, geom)

    parts.forEach((part, index) => {
      const rows = rowsOfPart(part)
      const named = item.kind === 'group' && Boolean(item.name)
      const head = named
      // Once a lane prints one head, every fragment in it reserves that line so
      // their tiles start on the same row; an unnamed group just prints
      // nothing. A lane with no named group at all spends no head line.
      const reserve = named || hasNamedGroup
      const height = (reserve ? geom.headHeight : 0) + heightOfRows(rows, geom)

      const start = column && column.height > 0 ? column.height + geom.groupGap : 0
      const fits = column && start + height <= budget
      // A continued fragment always starts a fresh column so the group's own
      // fragments stay consecutive and nothing else lands between them.
      if (!column || !fits || index > 0) openColumn()

      const offset = column.height > 0 ? column.height + geom.groupGap : 0
      column.fragments.push({
        key: `${lane.id}:${item.id ?? item.tiles[0]?.ref}:${index}`,
        kind: item.kind,
        id: item.id ?? item.tiles[0]?.id ?? null,
        name: item.name ?? null,
        head,
        // Space the head line even when nothing is printed, so a lane's tiles
        // stay on one baseline.
        reserve,
        continued: index > 0,
        rows,
        height,
        tiles: part,
      })
      column.height = offset + height
    })
  }

  return { columns, rowCount: columns.reduce((most, entry) => Math.max(most, entry.fragments.length), 0) }
}

export function packBoard(lanes, geom) {
  const packed = (lanes ?? []).map((lane) => ({ lane, ...packLane(lane, geom) }))

  return {
    lanes: packed,
    // Per-lane column counts: what the board is actually made of, which is what
    // the coverage readout compares against `target`.
    columns: packed.map((entry) => entry.columns.length),
    totalColumns: packed.reduce((sum, entry) => sum + entry.columns.length, 0),
    tileCount: packed.reduce(
      (sum, entry) =>
        sum +
        entry.columns.reduce(
          (count, column) =>
            count + column.fragments.reduce((n, fragment) => n + fragment.tiles.length, 0),
          0,
        ),
      0,
    ),
  }
}

// Coverage measured from rendered rectangles: each 4-unit column contributes
// the fraction of its width that is on screen, so a half-visible peek counts as
// half. This is what the geometry readout reports as `visible`.
export function visibleColumns(columnRects, viewport) {
  let total = 0
  for (const rect of columnRects) {
    const overlap = Math.min(rect.right, viewport.right) - Math.max(rect.left, viewport.left)
    if (overlap <= 0 || !rect.width) continue
    total += Math.min(1, overlap / rect.width)
  }
  return total
}
