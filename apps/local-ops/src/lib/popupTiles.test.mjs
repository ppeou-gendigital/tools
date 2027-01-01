import test from 'node:test'
import assert from 'node:assert/strict'
import {
  DEVICE_GROUP_ID,
  MEDIA_GROUP_ID,
  MEDIA_LINKS,
  PASEO_PROJECT,
  QUICK_TILES,
  toolLane,
} from './popupTiles.js'

const SIZE_PRESETS = [
  { id: 'size-375', width: 375, height: 812 },
  { id: 'size-768', width: 768, height: 1024 },
  { id: 'size-1024', width: 1024, height: 768 },
  { id: 'size-1440', width: 1440, height: 900 },
]

test('toolLane packs the breakpoint presets into one xs group', () => {
  const lane = toolLane(SIZE_PRESETS)
  assert.ok(lane)
  assert.equal(lane.id, 'tools')
  assert.equal(lane.items.length, 2)

  const [group] = lane.items
  assert.equal(group.id, DEVICE_GROUP_ID)
  assert.equal(group.name, 'Device sizes')
  assert.deepEqual(
    group.tiles.map((tile) => tile.ref),
    SIZE_PRESETS.map((preset) => preset.id),
  )
  for (const tile of group.tiles) {
    assert.equal(tile.kind, 'device')
    assert.equal(tile.size, 'xs')
  }
})

test('toolLane adds the media links as a second xs group', () => {
  const lane = toolLane(SIZE_PRESETS)
  const group = lane.items.find((item) => item.id === MEDIA_GROUP_ID)
  assert.ok(group)
  assert.equal(group.name, 'Media')
  assert.deepEqual(
    group.tiles.map((tile) => tile.ref),
    MEDIA_LINKS.map((link) => `link:${link.id}`),
  )
  for (const tile of group.tiles) {
    assert.equal(tile.kind, 'link')
    assert.equal(tile.size, 'xs')
  }
})

test('every tile in the tools lane takes the xs footprint', () => {
  const lane = toolLane(SIZE_PRESETS)
  const sizes = lane.items.flatMap((group) =>
    group.tiles.map((tile) => tile.size),
  )
  assert.ok(sizes.length > 0)
  assert.deepEqual(sizes, Array(sizes.length).fill('xs'))
})

test('the media links point at the media servers and open in Firefox', () => {
  assert.deepEqual(
    MEDIA_LINKS.map((link) => [link.label, link.href, link.app]),
    [
      ['Plex', 'http://10.10.1.21:32400', 'Firefox'],
      ['NextPVR', 'http://10.10.1.21:8866/', 'Firefox'],
      ['HDHomeRun', 'http://10.10.1.246/', 'Firefox'],
    ],
  )
})

test('toolLane drops hidden presets but keeps the media group', () => {
  const lane = toolLane([
    SIZE_PRESETS[0],
    { ...SIZE_PRESETS[1], hidden: true },
  ])
  const sizes = lane.items.find((item) => item.id === DEVICE_GROUP_ID)
  assert.deepEqual(
    sizes.tiles.map((tile) => tile.ref),
    ['size-375'],
  )
  assert.ok(lane.items.some((item) => item.id === MEDIA_GROUP_ID))
})

test('toolLane still holds the links when there are no size presets', () => {
  const lane = toolLane([])
  assert.equal(lane.items.length, 1)
  assert.equal(lane.items[0].id, MEDIA_GROUP_ID)
})


test('quick tiles have unique ids and known kinds', () => {
  const ids = QUICK_TILES.map((tile) => tile.id)
  assert.equal(new Set(ids).size, ids.length)
  for (const tile of QUICK_TILES) {
    assert.ok(['service', 'launcher', 'project'].includes(tile.kind), `${tile.id} kind`)
  }
})

test('the pinned project carries everything the open call needs', () => {
  assert.match(PASEO_PROJECT.id, /^prj_[A-Za-z0-9_-]{22}$/)
  assert.ok(PASEO_PROJECT.opener)
  assert.ok(PASEO_PROJECT.openerLabel)
  assert.ok(PASEO_PROJECT.path.startsWith('/'))
  assert.ok(PASEO_PROJECT.label)
  assert.equal(PASEO_PROJECT.size, '2x2')
})

test('the pinned project entry points at the descriptor, not a copy', () => {
  const entry = QUICK_TILES.find((tile) => tile.kind === 'project')
  assert.equal(entry.project, PASEO_PROJECT)
})

test('the 2x2 project leads the pinned set so the block packs in two rows', () => {
  assert.equal(QUICK_TILES[0].kind, 'project')
  assert.equal(QUICK_TILES.filter((tile) => tile.kind === 'project').length, 1)
})
