// The Frequent strip's model: group names, pin toggles, ordering and what a
// deleted bookmark does to a pin. Pure, so these are the contract.

import test from 'node:test'
import assert from 'node:assert/strict'
import {
  EMPTY_PINS,
  GROUP_NAME_MAX,
  addGroup,
  clampScroll,
  groupRows,
  moveGroup,
  movePin,
  normalizePinConfig,
  pinnedGroupIds,
  removeGroup,
  removePin,
  renameGroup,
  togglePin,
  visibleGroups,
} from './pins.js'

const bookmark = (id, overrides = {}) => ({
  id,
  url: `https://example.com/${id}`,
  title: `Title ${id}`,
  description: null,
  tag_keys: [],
  created_at: '2026-12-01T09:00:00.000Z',
  updated_at: '2026-12-01T09:00:00.000Z',
  open_count: 0,
  deleted_at: null,
  ...overrides,
})

const config = (groups) => normalizePinConfig({ groups })

test('nothing usable reads as no groups at all', () => {
  assert.deepEqual(normalizePinConfig(null), EMPTY_PINS)
  assert.deepEqual(normalizePinConfig({ groups: 'nope' }), EMPTY_PINS)
  assert.deepEqual(EMPTY_PINS.groups, [])
})

test('a stored group is kept as authored, without repeated pins', () => {
  const clean = config([
    {
      id: 'daily',
      name: '  Daily   things ',
      links: ['a', 'a', '', 'b', 7],
    },
  ])
  assert.deepEqual(clean.groups, [
    { id: 'daily', name: 'Daily things', links: ['a', 'b', '7'] },
  ])
})

test('bad or duplicate ids drop, and a missing name falls back to the id', () => {
  const clean = config([
    { id: 'daily', name: '', links: [] },
    { id: 'daily', name: 'Second', links: ['a'] },
    { id: 'not valid', name: 'Nope', links: [] },
    { id: '-nope', name: 'Nope', links: [] },
    null,
  ])
  assert.deepEqual(clean.groups, [{ id: 'daily', name: 'daily', links: [] }])
})

test('a long name is clamped, not rejected', () => {
  const clean = config([{ id: 'x', name: 'a'.repeat(80), links: [] }])
  assert.equal(clean.groups[0].name.length, GROUP_NAME_MAX)
})

test('adding a group makes a unique slug from its name', () => {
  let current = config([])
  const first = addGroup(current, 'Daily')
  current = first.config
  assert.deepEqual(first.group, { id: 'daily', name: 'Daily', links: [] })

  const second = addGroup(current, 'Daily')
  assert.equal(second.group.id, 'daily-2')

  const empty = addGroup(second.config, '   ')
  assert.equal(empty.group, null)
  assert.deepEqual(empty.config, second.config)
})

test('renaming trims and refuses to make a nameless group', () => {
  const current = config([{ id: 'daily', name: 'Daily', links: [] }])
  assert.equal(renameGroup(current, 'daily', '  Work stuff  ').groups[0].name, 'Work stuff')
  assert.equal(renameGroup(current, 'daily', '   ').groups[0].name, 'Daily')
  assert.deepEqual(renameGroup(current, 'missing', 'Other'), current)
})

test('removing a group leaves the pins of the others alone', () => {
  const current = config([
    { id: 'a', name: 'A', links: ['1'] },
    { id: 'b', name: 'B', links: ['2'] },
  ])
  assert.deepEqual(removeGroup(current, 'a').groups, [
    { id: 'b', name: 'B', links: ['2'] },
  ])
})

test('groups move one place at a time', () => {
  const current = config([
    { id: 'a', name: 'A', links: [] },
    { id: 'b', name: 'B', links: [] },
    { id: 'c', name: 'C', links: [] },
  ])
  assert.deepEqual(
    moveGroup(current, 'c', -1).groups.map((group) => group.id),
    ['a', 'c', 'b'],
  )
  assert.deepEqual(
    moveGroup(current, 'a', -1).groups.map((group) => group.id),
    ['a', 'b', 'c'],
  )
  assert.deepEqual(
    moveGroup(current, 'c', 1).groups.map((group) => group.id),
    ['a', 'b', 'c'],
  )
})

test('a pin toggles on and off, and only in its group', () => {
  const current = config([
    { id: 'a', name: 'A', links: ['1'] },
    { id: 'b', name: 'B', links: [] },
  ])

  const added = togglePin(current, 'b', '2')
  assert.deepEqual(added.groups[1].links, ['2'])
  assert.deepEqual(added.groups[0].links, ['1'])

  const removed = togglePin(added, 'b', '2')
  assert.deepEqual(removed.groups[1].links, [])

  assert.deepEqual(togglePin(current, 'missing', '2'), current)

  const same = togglePin(
    config([{ id: 'a', name: 'A', links: ['1'] }]),
    'a',
    '1',
  )
  assert.deepEqual(same.groups[0].links, [])
})

test('a bookmark knows every group it is pinned in', () => {
  const current = config([
    { id: 'a', name: 'A', links: ['1', '2'] },
    { id: 'b', name: 'B', links: ['2'] },
  ])
  assert.deepEqual(pinnedGroupIds(current, '2'), ['a', 'b'])
  assert.deepEqual(pinnedGroupIds(current, '1'), ['a'])
  assert.deepEqual(pinnedGroupIds(current, 'nope'), [])
})

test('pins move inside their group and can be removed', () => {
  const current = config([{ id: 'a', name: 'A', links: ['1', '2', '3'] }])
  assert.deepEqual(movePin(current, 'a', '3', -1).groups[0].links, ['1', '3', '2'])
  assert.deepEqual(movePin(current, 'a', '1', -1).groups[0].links, ['1', '2', '3'])
  assert.deepEqual(movePin(current, 'a', '9', 1).groups[0].links, ['1', '2', '3'])
  assert.deepEqual(removePin(current, 'a', '2').groups[0].links, ['1', '3'])
})

test('the strip resolves live bookmarks and drops deleted or missing pins', () => {
  const current = config([
    { id: 'a', name: 'A', links: ['one', 'gone', 'deleted', 'two'] },
    { id: 'empty', name: 'Empty', links: [] },
  ])
  const rows = groupRows(current, [
    bookmark('two'),
    bookmark('one'),
    bookmark('deleted', { deleted_at: '2026-12-20T09:00:00.000Z' }),
  ])

  assert.deepEqual(rows.map((group) => group.id), ['a', 'empty'])
  assert.deepEqual(rows[0].links.map((row) => row.id), ['one', 'two'])
  assert.equal(rows[0].links[0].name, 'Title one')
  assert.equal(rows[0].links[0].url, 'https://example.com/one')
  assert.deepEqual(rows[1].links, [])
})

test('only groups with a live pin reach the strip', () => {
  const current = config([
    { id: 'a', name: 'A', links: ['one'] },
    { id: 'empty', name: 'Empty', links: [] },
    { id: 'dead', name: 'Dead', links: ['gone'] },
  ])
  const rows = groupRows(current, [bookmark('one')])
  assert.deepEqual(visibleGroups(rows).map((group) => group.id), ['a'])
})

test('scroll clamps to the real range and survives junk', () => {
  assert.equal(clampScroll(120, 300), 120)
  assert.equal(clampScroll(400, 300), 300)
  assert.equal(clampScroll(-20, 300), 0)
  assert.equal(clampScroll('48', 300), 48)
  assert.equal(clampScroll('nope', 300), 0)
  assert.equal(clampScroll(20, -1), 0)
  assert.equal(clampScroll(20, Number.NaN), 0)
})
