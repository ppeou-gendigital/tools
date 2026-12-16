import test from 'node:test'
import assert from 'node:assert/strict'
import { PASEO_PROJECT, QUICK_TILES } from './popupTiles.js'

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
