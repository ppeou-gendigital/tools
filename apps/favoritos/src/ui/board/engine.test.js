// The engine against the doc's worked numbers. These are geometry rules, not
// snapshots: when one changes, the reference demo and docs/metro.md change too.

import test from 'node:test'
import assert from 'node:assert/strict'
import {
  AUTO_MIN,
  LANE_PEEK,
  POPUP_UNIT,
  demote,
  fadeState,
  measureBoard,
  packBoard,
  panThumb,
  tierFor,
  visibleColumns,
} from './engine.js'

const near = (actual, expected, epsilon = 0.01) =>
  assert.ok(Math.abs(actual - expected) < epsilon, `${actual} is not within ${epsilon} of ${expected}`)

test('a 1440×900 board is u80 with 8 rows and a 3-lane floor', () => {
  const geom = measureBoard({
    viewportWidth: 1440,
    viewportHeight: 900,
    panWidth: 1408,
    panHeight: 828,
    laneHeads: true,
    groupHeads: true,
  })

  assert.equal(geom.u, 80)
  assert.equal(geom.gap, 10)
  assert.equal(geom.half, 35)
  assert.equal(geom.laneWidth, 350)
  assert.equal(geom.laneGap, 80)
  assert.equal(geom.groupGap, 40)
  near(geom.headHeight, 27.6)
  near(geom.laneHeadHeight, 24)
  assert.equal(geom.maxRows, 8)
  assert.equal(geom.floor, 3)
  near(geom.target, 3.1)
  near(geom.estimate, 3.33)
})

test('an 800×600 board is u64 with 6 rows', () => {
  const geom = measureBoard({
    viewportWidth: 800,
    viewportHeight: 600,
    panWidth: 768,
    panHeight: 528,
    laneHeads: true,
    groupHeads: true,
  })

  assert.equal(geom.u, 64)
  assert.equal(geom.gap, 8)
  assert.equal(geom.laneWidth, 280)
  assert.equal(geom.laneGap, 32)
  assert.equal(geom.maxRows, 6)
  assert.equal(geom.floor, 2)
  near(geom.estimate, 2.5)
})

test('the shipped popup pan is u80: 4 rows, two whole lanes, no peek', () => {
  const geom = measureBoard({
    viewportWidth: 800,
    viewportHeight: 600,
    panWidth: 764,
    panHeight: 482,
    unitMode: 'manual',
    unit: POPUP_UNIT,
    // The board has no lane names: the type group head is the label, so the
    // lane-head line is gone and the pan gives its 24px to the groups.
    groupHeads: true,
  })

  assert.equal(geom.u, 80)
  assert.equal(geom.gap, 10)
  assert.equal(geom.half, 35)
  assert.equal(geom.laneWidth, 350)
  assert.equal(geom.laneGap, 40)
  assert.equal(geom.laneHeadHeight, 0)
  assert.equal(geom.maxRows, 4)
  // 740 of the 764 available: the third lane starts past the edge, so the
  // estimate is the two whole lanes, with no fractional column.
  near(geom.estimate, 2)
  near(geom.target, 2.1)
})

test('a 390-wide board keeps one full lane and a peek', () => {
  const geom = measureBoard({
    viewportWidth: 390,
    viewportHeight: 844,
    panWidth: 358,
    panHeight: 772,
    laneHeads: true,
    groupHeads: true,
  })

  assert.equal(geom.u, 64)
  assert.equal(geom.maxRows, 9)
  assert.equal(geom.floor, 1)
  near(geom.estimate, 1.15)
  assert.ok(geom.estimate >= geom.target, 'the tier floor still fits at the smallest viewport')
})

test('the doc’s 489-tall popup pan still gives 4 rows', () => {
  const geom = measureBoard({
    viewportWidth: 800,
    viewportHeight: 600,
    panWidth: 800,
    panHeight: 489,
    unitMode: 'manual',
    unit: 80,
    laneHeads: true,
    groupHeads: true,
  })

  assert.equal(geom.u, 80)
  assert.equal(geom.maxRows, 4)
})

test('auto steps down only, and never below 64', () => {
  const geom = measureBoard({
    viewportWidth: 1440,
    viewportHeight: 900,
    panWidth: 800,
    panHeight: 828,
    laneHeads: true,
    groupHeads: true,
  })

  assert.equal(geom.u, AUTO_MIN)
  assert.ok(geom.estimate < geom.target, 'the narrow pan cannot meet the floor; the floor wins')
})

test('auto never grows past 80 on a huge viewport', () => {
  const geom = measureBoard({
    viewportWidth: 2560,
    viewportHeight: 1440,
    panWidth: 2528,
    panHeight: 1368,
    laneHeads: true,
    groupHeads: true,
  })
  assert.equal(geom.u, 80)
})

test('coverage tiers change exactly at the documented widths', () => {
  assert.equal(tierFor(699).floor, 1)
  assert.equal(tierFor(700).floor, 2)
  assert.equal(tierFor(1023).floor, 2)
  assert.equal(tierFor(1024).floor, 3)
  assert.equal(tierFor(1199).laneGapRatio, 0.5)
  assert.equal(tierFor(1200).laneGapRatio, 1)
  assert.equal(tierFor(1679).floor, 3)
  assert.equal(tierFor(1680).floor, 4)
  assert.equal(tierFor(2399).floor, 4)
  assert.equal(tierFor(2400).floor, 5)
  assert.equal(LANE_PEEK, 0.1)
})

test('footprints fall back on height only', () => {
  assert.equal(demote('4x4', 4), '4x4')
  assert.equal(demote('4x4', 3), '2x2')
  assert.equal(demote('4x4', 1), '1x1')
  assert.equal(demote('4x2', 2), '4x2')
  assert.equal(demote('4x2', 1), '1x1')
  assert.equal(demote('2x2', 1), '1x1')
  assert.equal(demote('1x1', 1), '1x1')
  assert.equal(demote('xs', 1), 'xs')
})

function pageGeom(overrides = {}) {
  return {
    u: 64,
    gap: 8,
    half: 28,
    laneWidth: 280,
    laneGap: 32,
    groupGap: 32,
    headHeight: 22.08,
    laneHeadHeight: 0,
    reserve: 22.08,
    maxRows: 4,
    ...overrides,
  }
}

test('a group too tall for one column continues into a fresh column', () => {
  const tiles = Array.from({ length: 5 }, (_, index) => ({
    ref: `b${index}`,
    size: '2x2',
    name: `B${index}`,
  }))
  const lanes = [{ id: 'it', name: 'IT', items: [{ id: 'llm', key: 'it:llm', name: 'llm', aside: '5 links', tiles }] }]
  const packed = packBoard(lanes, pageGeom())

  assert.deepEqual(packed[0].columns.map((column) => column.fragments.length), [1, 1, 1])
  assert.deepEqual(packed[0].columns.map((column) => column.fragments[0].tiles.length), [2, 2, 1])
  assert.equal(packed[0].columns[0].fragments[0].continued, false)
  assert.equal(packed[0].columns[1].fragments[0].continued, true)
  assert.equal(packed[0].columns[1].fragments[0].name, 'llm')
})

test('a one-row column demotes every large footprint to 1×1', () => {
  const lanes = [
    {
      id: 'it',
      name: 'IT',
      items: [
        {
          id: 'llm',
          key: 'it:llm',
          name: 'llm',
          aside: '',
          tiles: [
            { ref: 'a', size: '4x4', name: 'A' },
            { ref: 'b', size: '4x2', name: 'B' },
            { ref: 'c', size: '2x2', name: 'C' },
            { ref: 'd', size: 'xs', name: 'D' },
          ],
        },
      ],
    },
  ]
  const packed = packBoard(lanes, pageGeom({ maxRows: 1 }))
  const sizes = packed[0].columns.flatMap((column) => column.fragments.flatMap((fragment) => fragment.tiles.map((tile) => tile.size)))
  assert.deepEqual(sizes, ['1x1', '1x1', '1x1', 'xs'])
})

test('two groups share a column only when the second fits whole', () => {
  const small = (ref) => ({ ref, size: '1x1', name: ref })
  const lanes = [
    {
      id: 'it',
      name: 'IT',
      items: [
        { id: 'a', key: 'it:a', name: 'a', aside: '', tiles: [small('a1'), small('a2')] },
        { id: 'b', key: 'it:b', name: 'b', aside: '', tiles: [small('b1')] },
      ],
    },
  ]
  const packed = packBoard(lanes, pageGeom({ maxRows: 6 }))
  assert.equal(packed[0].columns.length, 1)
  assert.equal(packed[0].columns[0].fragments.length, 2)
})

test('coverage counts columns and caps each at one', () => {
  const rects = [
    { left: 0, right: 280 },
    { left: 312, right: 592 },
  ]
  near(visibleColumns(rects, { left: 0, right: 500 }), 1 + 188 / 280)
  assert.equal(visibleColumns(rects, { left: 600, right: 800 }), 0)
})

test('the pan thumb never drops below 28px and stays inside its track', () => {
  const atStart = panThumb({ clientWidth: 1000, scrollWidth: 3000, scrollLeft: 0 })
  assert.deepEqual(atStart.visible, true)
  near(atStart.width, 321.33)
  assert.equal(atStart.left, 18)

  const atEnd = panThumb({ clientWidth: 1000, scrollWidth: 3000, scrollLeft: 2000 })
  near(atEnd.left, 18 + (964 - 321.33))

  assert.equal(panThumb({ clientWidth: 1000, scrollWidth: 1000, scrollLeft: 0 }).visible, false)

  const tinyTrack = panThumb({ clientWidth: 40, scrollWidth: 400, scrollLeft: 0 })
  assert.equal(tinyTrack.width, 4)
})

test('the fade state names which side still has content', () => {
  assert.equal(fadeState({ clientWidth: 500, scrollWidth: 500, scrollLeft: 0 }), 'none')
  assert.equal(fadeState({ clientWidth: 500, scrollWidth: 1500, scrollLeft: 0 }), 'end')
  assert.equal(fadeState({ clientWidth: 500, scrollWidth: 1500, scrollLeft: 500 }), 'middle')
  assert.equal(fadeState({ clientWidth: 500, scrollWidth: 1500, scrollLeft: 1000 }), 'start')
})
