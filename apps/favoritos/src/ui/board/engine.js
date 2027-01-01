// The Metro geometry engine. Pure functions only: no DOM, no React, no clocks.
// The demo (demo/metro.html) is the reference implementation; this is the same
// engine with the app's names and no lab drawer.
//
// A board is measured from the pan, not the window. The viewport only decides
// the coverage tier and the comfortable unit.

export const MIN_UNIT = 56
export const MAX_UNIT = 104
export const AUTO_MIN = 64
export const AUTO_MAX = 80
// The popup pins its unit: a 1×1 tile there has to be the size it is on the
// home board, whose auto mode never exceeds 80. Manual skips the fit check, so
// at 800×600 two 350px lanes fill 740 of the 764 available and the third is
// entirely off-screen (docs/metro.md §10).
export const POPUP_UNIT = 80
export const COLUMNS = 8
export const LANE_PEEK = 0.1
export const PAN_FOOT = 36

// Half-cell footprints. A small tile is 2×2 half cells, which is exactly one
// unit; xs is one half cell.
export const SIZES = {
  xs: [1, 1],
  '1x1': [2, 2],
  '2x2': [4, 4],
  '4x2': [8, 4],
  '4x4': [8, 8],
}

const clamp = (value, lo, hi) => Math.min(hi, Math.max(lo, value))

export function tierFor(viewportWidth) {
  if (viewportWidth < 700) return { floor: 1, laneGapRatio: 0.5 }
  if (viewportWidth < 1024) return { floor: 2, laneGapRatio: 0.5 }
  if (viewportWidth < 1200) return { floor: 3, laneGapRatio: 0.5 }
  if (viewportWidth < 1680) return { floor: 3, laneGapRatio: 1 }
  if (viewportWidth < 2400) return { floor: 4, laneGapRatio: 1 }
  return { floor: 5, laneGapRatio: 1 }
}

function geometryFor(unit, options, tier) {
  const { panWidth, panHeight, laneGap, laneHeads, groupHeads } = options
  const gap = Math.round(unit / 8)
  const half = (unit - gap) / 2
  const laneWidth = 4 * unit + 3 * gap
  const ratio = laneGap === 'auto' ? tier.laneGapRatio : Number(laneGap)
  const laneGapPx = Math.round(unit * ratio)
  const groupGap = Math.round(unit / 2)
  const headHeight = 0.345 * unit
  const laneHeadHeight = laneHeads ? 0.3 * unit : 0
  const height = Math.max(panHeight - PAN_FOOT - laneHeadHeight, unit)
  // A named group costs its head line. The app always names tag groups, so the
  // UI passes groupHeads: true; the option keeps the engine faithful to the doc.
  const reserve = groupHeads ? headHeight : 0
  const maxRows = Math.max(1, Math.floor((height - reserve + gap) / (unit + gap)))

  const available = Math.max(panWidth - 4, 240)
  const laneStep = laneWidth + laneGapPx
  const whole = Math.max(1, Math.floor((available + laneGapPx) / laneStep))
  const part = clamp((available - whole * laneStep) / laneWidth, 0, 1)

  return {
    u: unit,
    gap,
    half,
    laneWidth,
    laneGap: laneGapPx,
    groupGap,
    headHeight,
    laneHeadHeight,
    reserve,
    maxRows,
    available,
    floor: tier.floor,
    target: tier.floor + LANE_PEEK,
    estimate: whole + part,
    height,
    panWidth,
    panHeight,
    laneHeads,
    groupHeads,
  }
}

// Auto starts at the comfortable unit and steps down only, to AUTO_MIN. A wider
// window must not make tiles bigger than the comfortable size, and a narrower
// one may have to live below the tier's floor rather than shrink forever.
export function measureBoard({
  viewportWidth,
  viewportHeight,
  panWidth,
  panHeight,
  unitMode = 'auto',
  unit = AUTO_MAX,
  laneGap = 'auto',
  laneHeads = false,
  groupHeads = false,
} = {}) {
  const tier = tierFor(viewportWidth)
  const options = { panWidth, panHeight, laneGap, laneHeads, groupHeads }

  if (unitMode === 'manual') {
    const manual = clamp(Math.round(unit / 4) * 4, MIN_UNIT, MAX_UNIT)
    return geometryFor(manual, options, tier)
  }

  const comfortable = clamp(
    Math.round(Math.min(viewportWidth / 16, viewportHeight / 11) / 8) * 8,
    AUTO_MIN,
    AUTO_MAX,
  )

  let candidate = comfortable
  while (candidate > AUTO_MIN) {
    const geom = geometryFor(candidate, options, tier)
    if (geom.estimate + 1e-9 >= geom.target) return geom
    candidate -= 4
  }
  return geometryFor(AUTO_MIN, options, tier)
}

// Height-only fallback, decided before packing. Panning never changes a tile's
// footprint, which is what keeps the board from shuffling under the pointer.
export function demote(size, rows) {
  if (!SIZES[size]) return '1x1'
  if (size === '4x4') return rows >= 4 ? '4x4' : rows >= 2 ? '2x2' : '1x1'
  if (size === '4x2' || size === '2x2') return rows >= 2 ? size : '1x1'
  return size
}

function packSlice(tiles, maxHalfRows) {
  const occupied = Array.from({ length: maxHalfRows }, () => new Array(COLUMNS).fill(false))
  const placed = []
  let index = 0

  for (; index < tiles.length; index++) {
    const tile = tiles[index]
    const [w, h] = SIZES[tile.size]
    if (h > maxHalfRows) break

    let spot = null
    for (let r = 0; r <= maxHalfRows - h && !spot; r++) {
      for (let x = 0; x <= COLUMNS - w; x++) {
        let fits = true
        for (let dy = 0; dy < h && fits; dy++) {
          for (let dx = 0; dx < w; dx++) {
            if (occupied[r + dy][x + dx]) {
              fits = false
              break
            }
          }
        }
        if (fits) {
          spot = { r, x }
          break
        }
      }
    }
    if (!spot) break

    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) occupied[spot.r + dy][spot.x + dx] = true
    }
    placed.push({ ...tile, x: spot.x, r: spot.r, w, h })
  }

  let used = 0
  for (const tile of placed) used = Math.max(used, tile.r + tile.h)
  return { placed, used, rest: tiles.slice(index) }
}

function packAll(tiles, maxHalfRows) {
  const slices = []
  let rest = tiles
  let guard = 0
  while (rest.length && guard++ < 60) {
    const slice = packSlice(rest, maxHalfRows)
    if (!slice.placed.length) break
    slices.push(slice)
    rest = slice.rest
  }
  return slices
}

export function packBoard(lanes, geom) {
  const { u, gap, half, groupGap, reserve, maxRows } = geom
  const columnHeight = maxRows * u + (maxRows - 1) * gap
  const freshHalf = Math.max(2, Math.floor((columnHeight - reserve + gap) / (half + gap)))
  const px = (halfRows) => (halfRows > 0 ? halfRows * half + (halfRows - 1) * gap : 0)

  return lanes.map((lane) => {
    const columns = []
    let column = { fragments: [], used: 0 }
    const close = () => {
      if (column && column.fragments.length) columns.push(column)
      column = null
    }
    const open = () => {
      column = { fragments: [], used: 0 }
    }
    open()

    for (const item of lane.items) {
      const tiles = item.tiles.map((tile) => {
        let size = demote(tile.size, maxRows)
        // A named fragment's head also costs room, so a 2×2 can still be too
        // tall for a fresh slice at tiny windows. Step down instead of dropping.
        while (SIZES[size][1] > freshHalf) {
          if (size === '4x4') size = '2x2'
          else if (size === '2x2' || size === '4x2') size = '1x1'
          else break
        }
        return { ...tile, size }
      })
      const slices = packAll(tiles, freshHalf)
      if (!slices.length) continue

      const named = Boolean(item.name)
      const make = (slice, continued, part) => ({
        id: `${item.id}:${part}`,
        itemId: item.id,
        key: item.key ?? null,
        name: named ? item.name : null,
        aside: named ? (item.aside ?? '') : '',
        icon: named ? (item.icon ?? null) : null,
        head: named,
        reserve,
        continued,
        used: slice.used,
        height: reserve + px(slice.used),
        tiles: slice.placed,
      })
      const cost = (slice) => reserve + px(slice.used)

      if (slices.length === 1) {
        const fragment = make(slices[0], false, 0)
        const height = cost(slices[0])
        if (!column.fragments.length) {
          column.fragments.push(fragment)
          column.used = height
        } else if (column.used + groupGap + height <= columnHeight + 0.01) {
          column.fragments.push(fragment)
          column.used += groupGap + height
        } else {
          close()
          open()
          column.fragments.push(fragment)
          column.used = height
        }
      } else {
        if (column.fragments.length) close()
        slices.forEach((slice, index) => {
          if (index > 0 || !column) {
            close()
            open()
          }
          column.fragments.push(make(slice, index > 0, index))
          column.used = cost(slice)
        })
      }
    }

    close()
    return { lane, columns }
  })
}

// The pan's fade state: which side still has content beyond the edge.
export function fadeState({ clientWidth, scrollWidth, scrollLeft }) {
  const max = scrollWidth - clientWidth
  if (max <= 1) return 'none'
  if (scrollLeft <= 1) return 'end'
  if (scrollLeft >= max - 1) return 'start'
  return 'middle'
}

export function panThumb({ clientWidth, scrollWidth, scrollLeft, inset = 18, min = 28 }) {
  const max = Math.max(0, scrollWidth - clientWidth)
  const track = Math.max(0, clientWidth - inset * 2)
  if (max <= 1 || track <= 0) return { visible: false, width: 0, left: inset }

  const ratio = clientWidth / scrollWidth
  const width = Math.min(track, Math.max(min, ratio * track))
  const left = inset + (scrollLeft / max) * (track - width)
  return { visible: true, width, left }
}

// Coverage: for every rendered column, the fraction of its width inside the
// pan, capped at one. Wrapped lanes count each continuation column.
export function visibleColumns(rects, viewport) {
  let total = 0
  for (const rect of rects) {
    const width = rect.right - rect.left
    if (width <= 0) continue
    const overlap = Math.min(rect.right, viewport.right) - Math.max(rect.left, viewport.left)
    if (overlap > 0) total += Math.min(overlap / width, 1)
  }
  return total
}
