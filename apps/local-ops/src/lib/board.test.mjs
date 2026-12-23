import test from 'node:test'
import assert from 'node:assert/strict'
import {
  FOOTPRINTS,
  autoUnit,
  fitFootprint,
  laneGapRatio,
  measureBoard,
  packBoard,
  packLane,
  packTiles,
  tierFor,
  visibleColumns,
} from './board.js'

const geom = (overrides = {}) => ({
  u: 80,
  gap: 10,
  laneGap: 80,
  laneWidth: 350,
  headHeight: 27.6,
  groupGap: 40,
  laneHeadHeight: 0,
  maxRows: 8,
  target: 3.1,
  tier: 3,
  estimate: 3.1,
  ...overrides,
})

const tile = (ref, size) => ({ ref, kind: 'service', id: ref, size })

test('lane tiers step at 700, 1024, 1680 and 2400', () => {
  assert.equal(tierFor(699).lanes, 1)
  assert.equal(tierFor(700).lanes, 2)
  assert.equal(tierFor(1023).lanes, 2)
  assert.equal(tierFor(1024).lanes, 3)
  assert.equal(tierFor(1679).lanes, 3)
  assert.equal(tierFor(1680).lanes, 4)
  assert.equal(tierFor(2400).lanes, 5)
})

test('the auto unit is clamped to 64–80 in steps of 8', () => {
  assert.equal(autoUnit(1440, 900), 80)
  assert.equal(autoUnit(900, 700), 64)
  assert.ok(autoUnit(390, 844) >= 64)
  assert.equal(autoUnit(3840, 2160), 80)
  assert.equal(autoUnit(1000, 1000) % 8, 0)
})

test('the lane gap is half a unit narrowly and a whole unit widely', () => {
  assert.equal(laneGapRatio(1024), 0.5)
  assert.equal(laneGapRatio(1440), 1)
  assert.equal(laneGapRatio(1024, '1.5'), 1.5)
  assert.equal(laneGapRatio(1440, '0.5'), 0.5)
})

test('a measured board reports whole lanes plus a peek', () => {
  const at1440 = measureBoard({
    viewportWidth: 1440,
    viewportHeight: 900,
    panWidth: 1440,
    panHeight: 828,
  })

  assert.equal(at1440.u, 80)
  assert.equal(at1440.tier, 3)
  assert.equal(at1440.target, 3.1)
  assert.equal(at1440.maxRows, 8)
  assert.equal(at1440.gap, 10)
  assert.equal(at1440.laneGap, 80)
  assert.ok(at1440.estimate >= 3.1)
})

test('a short pan demands fewer rows, never zero', () => {
  const short = measureBoard({
    viewportWidth: 390,
    viewportHeight: 844,
    panWidth: 390,
    panHeight: 772,
    laneHeadHeight: 24,
  })

  assert.equal(short.tier, 1)
  assert.equal(short.laneGap, Math.round(short.u * 0.5))
  assert.ok(short.maxRows >= 1)
  // A phone lands on 9 rows, not the demo's old 10, because the job strip and
  // the lane head line come out of the pan first.
  assert.ok(short.maxRows <= 9)

  const tiny = measureBoard({ viewportWidth: 390, viewportHeight: 200, panWidth: 390, panHeight: 80 })
  assert.equal(tiny.maxRows, 1)
})

test('a manual unit is honoured and clamped', () => {
  const manual = measureBoard({
    viewportWidth: 1440,
    viewportHeight: 900,
    panWidth: 1440,
    panHeight: 828,
    unitMode: 'manual',
    unit: 96,
  })
  assert.equal(manual.u, 96)

  const clamped = measureBoard({
    viewportWidth: 1440,
    viewportHeight: 900,
    panWidth: 1440,
    panHeight: 828,
    unitMode: 'manual',
    unit: 140,
  })
  assert.equal(clamped.u, 104)
})

test('footprints demote only as far as the column requires', () => {
  assert.equal(fitFootprint('4x4', 8), '4x4')
  assert.equal(fitFootprint('4x4', 3), '2x2')
  assert.equal(fitFootprint('4x4', 1), '1x1')
  assert.equal(fitFootprint('4x2', 2), '4x2')
  assert.equal(fitFootprint('4x2', 1), '1x1')
  assert.equal(fitFootprint('2x2', 1), '1x1')
  assert.equal(fitFootprint('1x1', 1), '1x1')
  // A half tile needs half a row, so it survives the shortest column.
  assert.equal(fitFootprint('xs', 1), 'xs')
  assert.equal(fitFootprint('xs', 8), 'xs')
})

test('a service group packs into four rows, one column', () => {
  const faces = [
    tile('status', '2x2'),
    tile('start', '1x1'),
    tile('stop', '1x1'),
    tile('restart', '1x1'),
    tile('open', '1x1'),
    tile('log', '4x2'),
  ]

  const parts = packTiles(faces, geom())
  assert.equal(parts.length, 1)
  // Half cells: a small tile spans 2×2, a medium 4×4, a wide 8×4.
  assert.deepEqual(
    parts[0].map((placed) => [placed.ref, placed.r, placed.x, placed.w, placed.h]),
    [
      ['status', 0, 0, 4, 4],
      ['start', 0, 4, 2, 2],
      ['stop', 0, 6, 2, 2],
      ['restart', 2, 4, 2, 2],
      ['open', 2, 6, 2, 2],
      ['log', 4, 0, 8, 4],
    ],
  )
})

test('a tile that does not fit opens a new column instead of splitting', () => {
  const parts = packTiles([tile('a', '4x2'), tile('b', '4x2'), tile('c', '4x2')], geom({ maxRows: 2 }))
  assert.equal(parts.length, 3)
  assert.deepEqual(
    parts.map((part) => part[0].ref),
    ['a', 'b', 'c'],
  )
})

test('a 2x2 door and three 1x1 quick tiles pack in two rows, one corner free', () => {
  const parts = packTiles(
    [tile('project', '2x2'), tile('restart', '1x1'), tile('chrome', '1x1'), tile('opera', '1x1')],
    geom(),
  )

  assert.equal(parts.length, 1)
  assert.deepEqual(
    parts[0].map((placed) => [placed.ref, placed.r, placed.x, placed.w, placed.h]),
    [
      ['project', 0, 0, 4, 4],
      ['restart', 0, 4, 2, 2],
      ['chrome', 0, 6, 2, 2],
      ['opera', 2, 4, 2, 2],
    ],
  )
  assert.equal(Math.max(...parts[0].map((placed) => placed.r + placed.h)), 4)
})

test('four xs tiles take the area of one small tile in half a row', () => {
  const parts = packTiles(
    [tile('a', 'xs'), tile('b', 'xs'), tile('c', 'xs'), tile('d', 'xs')],
    geom(),
  )

  assert.equal(parts.length, 1)
  assert.deepEqual(
    parts[0].map((placed) => [placed.ref, placed.r, placed.x, placed.w, placed.h]),
    [
      ['a', 0, 0, 1, 1],
      ['b', 0, 1, 1, 1],
      ['c', 0, 2, 1, 1],
      ['d', 0, 3, 1, 1],
    ],
  )
  // Four half cells cover exactly the 2×2 half cells of a small tile.
  assert.equal(FOOTPRINTS['1x1'].w, 2 * FOOTPRINTS.xs.w)
  assert.equal(FOOTPRINTS['1x1'].h, 2 * FOOTPRINTS.xs.h)
  assert.equal(Math.max(...parts[0].map((placed) => placed.r + placed.h)), 1)
})

test('an xs tile interlocks with a small tile inside one column', () => {
  const parts = packTiles(
    [tile('mark', 'xs'), tile('cell', '1x1'), tile('tail', 'xs')],
    geom(),
  )

  assert.deepEqual(
    parts[0].map((placed) => [placed.ref, placed.r, placed.x, placed.w, placed.h]),
    [
      ['mark', 0, 0, 1, 1],
      ['cell', 0, 1, 2, 2],
      ['tail', 0, 3, 1, 1],
    ],
  )
})

test('a one-unit column still holds xs and small tiles', () => {
  const one = geom({ maxRows: 1 })
  const parts = packTiles([tile('a', 'xs'), tile('cell', '1x1'), tile('b', 'xs')], one)
  assert.equal(parts.length, 1)
  assert.deepEqual(
    parts[0].map((placed) => [placed.ref, placed.r, placed.x, placed.w, placed.h]),
    [
      ['a', 0, 0, 1, 1],
      ['cell', 0, 1, 2, 2],
      ['b', 0, 3, 1, 1],
    ],
  )
  // The row of tiles occupies one whole unit (two half rows).
  const lane = packLane(
    {
      id: 'lane',
      items: [
        {
          kind: 'group',
          id: 'one',
          tiles: [tile('a', 'xs'), tile('cell', '1x1'), tile('b', 'xs')],
        },
      ],
    },
    one,
  )
  assert.equal(lane.columns[0].fragments[0].rows, 2)
})

test('two small groups stack inside one lane column', () => {
  const lane = {
    id: 'lane',
    items: [
      { kind: 'group', id: 'one', name: 'One', tiles: [tile('a', '1x1')] },
      { kind: 'group', id: 'two', name: 'Two', tiles: [tile('b', '1x1')] },
    ],
  }

  const packed = packLane(lane, geom())
  assert.equal(packed.columns.length, 1)
  assert.deepEqual(
    packed.columns[0].fragments.map((fragment) => fragment.id),
    ['one', 'two'],
  )
  // Each fragment is a head plus one row, separated by the group gap.
  const first = packed.columns[0].fragments[0]
  const second = packed.columns[0].fragments[1]
  assert.equal(first.height, 80 + 27.6)
  assert.equal(second.head, true)
  assert.equal(packed.columns[0].height, first.height + 40 + second.height)
})

test('a group too tall for the column continues into the next, head repeated', () => {
  const lane = {
    id: 'lane',
    items: [
      { kind: 'group', id: 'long', name: 'Long', tiles: [tile('a', '4x2'), tile('b', '4x2')] },
    ],
  }

  const packed = packLane(lane, geom({ maxRows: 2 }))
  assert.equal(packed.columns.length, 2)
  assert.deepEqual(
    packed.columns.map((column) => column.fragments[0].continued),
    [false, true],
  )
  // Both fragments are named, so both print a head.
  assert.deepEqual(
    packed.columns.map((column) => column.fragments[0].head),
    [true, true],
  )
})

test('an unnamed group prints no head and spends no line', () => {
  const lane = {
    id: 'lane',
    items: [{ kind: 'group', id: 'quiet', tiles: [tile('a', '2x2')] }],
  }

  const packed = packLane(lane, geom())
  const [fragment] = packed.columns[0].fragments
  assert.equal(fragment.head, false)
  assert.equal(fragment.reserve, false)
  assert.equal(fragment.height, 2 * 80 + 10)
})

test('an all-unnamed lane still reserves the line when the board prints heads', () => {
  const lane = {
    id: 'lane',
    items: [{ kind: 'tile', tiles: [tile('action/demo-etl', '1x1')] }],
  }

  const packed = packLane(lane, geom({ groupHeads: true }))
  const [fragment] = packed.columns[0].fragments
  assert.equal(fragment.head, false)
  assert.equal(fragment.reserve, true)
  assert.equal(fragment.height, 80 + 27.6)
})

test('an unnamed group after a named one reserves the head line but prints nothing', () => {
  const lane = {
    id: 'lane',
    items: [
      { kind: 'group', id: 'named', name: 'Named', tiles: [tile('a', '1x1')] },
      { kind: 'group', id: 'quiet', tiles: [tile('b', '1x1')] },
    ],
  }

  const packed = packLane(lane, geom())
  const [first, second] = packed.columns[0].fragments
  assert.equal(first.head, true)
  assert.equal(second.head, false)
  assert.equal(second.reserve, true)
  // The quiet group's tiles start on the same row as the named group's.
  assert.equal(second.height, first.height)
})

test('a bare tile packs like an unnamed group: no head, ordinary gaps', () => {
  const lane = {
    id: 'lane',
    items: [
      { kind: 'tile', tiles: [tile('action/demo-etl', '4x2')] },
      { kind: 'tile', tiles: [tile('action/other', '4x2')] },
    ],
  }

  const packed = packLane(lane, geom({ maxRows: 8 }))
  assert.equal(packed.columns.length, 1)
  assert.equal(packed.columns[0].fragments.length, 2)
  assert.equal(packed.columns[0].fragments[0].head, false)
  assert.equal(packed.columns[0].fragments[0].height, 2 * 80 + 10)
  // The ½u gap still separates it from the next item.
  assert.equal(packed.columns[0].height, 2 * 170 + 40)
})

test('an empty lane has no columns and an empty group is skipped', () => {
  assert.deepEqual(packLane({ id: 'empty', items: [] }, geom()).columns, [])
  assert.deepEqual(
    packLane({ id: 'lane', items: [{ kind: 'group', id: 'g', name: 'G', tiles: [] }] }, geom()).columns,
    [],
  )
})

test('packBoard reports per-lane column counts and tile totals', () => {
  const lanes = [
    {
      id: 'aem',
      name: 'AEM',
      items: [
        { kind: 'group', id: 'author', name: 'Author', tiles: [tile('status', '2x2'), tile('log', '4x2')] },
        { kind: 'group', id: 'publish', name: 'Publish', tiles: [tile('status2', '2x2'), tile('log2', '4x2')] },
      ],
    },
    { id: 'jobs', items: [{ kind: 'tile', tiles: [tile('action', '4x2')] }] },
  ]

  const board = packBoard(lanes, geom())
  assert.deepEqual(board.columns, [2, 1])
  assert.equal(board.totalColumns, 3)
  assert.equal(board.tileCount, 5)
})

test('the same group id can appear in two lanes', () => {
  const lane = {
    id: 'lane',
    items: [{ kind: 'group', id: 'browsers', name: 'Browsers', tiles: [tile('chrome', '1x1')] }],
  }
  const board = packBoard([lane, { ...lane, id: 'lane-2' }], geom())

  assert.equal(board.lanes.length, 2)
  assert.deepEqual(board.columns, [1, 1])
  assert.equal(board.lanes[0].columns[0].fragments[0].key.startsWith('lane:'), true)
})

test('coverage counts a half-visible column as half', () => {
  const rects = [
    { left: 0, right: 350, width: 350 },
    { left: 430, right: 780, width: 350 },
    { left: 860, right: 1210, width: 350 },
    { left: 1290, right: 1640, width: 350 },
  ]

  assert.equal(visibleColumns(rects, { left: 0, right: 1440 }), 3 + 150 / 350)
  assert.equal(visibleColumns([], { left: 0, right: 1440 }), 0)
  assert.equal(visibleColumns([{ left: 2000, right: 2350, width: 350 }], { left: 0, right: 1440 }), 0)
})

test('footprints match the 8.1 shapes, measured in half cells', () => {
  assert.deepEqual(FOOTPRINTS.xs, { w: 1, h: 1 })
  assert.deepEqual(FOOTPRINTS['1x1'], { w: 2, h: 2 })
  assert.deepEqual(FOOTPRINTS['2x2'], { w: 4, h: 4 })
  assert.deepEqual(FOOTPRINTS['4x2'], { w: 8, h: 4 })
  assert.deepEqual(FOOTPRINTS['4x4'], { w: 8, h: 8 })
})
