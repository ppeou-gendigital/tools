// Record shapes in, board pieces out. No store, no DOM: the page reads once and
// this decides what the lanes hold.

import test from 'node:test'
import assert from 'node:assert/strict'
import { groupsFrom, laneCountFor, lanesFor, lanesFrom } from './model.js'

const type = (key, name, sortOrder) => ({
  key,
  name,
  icon: 'server',
  color_token: 'cyan',
  sort_order: sortOrder,
  updated_at: '2026-12-17T09:00:00.000Z',
  deleted_at: null,
})

const tag = (id, type_key, label, overrides = {}) => ({
  id,
  type_key,
  label,
  is_archived: false,
  merged_into: null,
  updated_at: '2026-12-17T09:00:00.000Z',
  deleted_at: null,
  ...overrides,
})

let counter = 0
const bookmark = (overrides = {}) => {
  counter += 1
  const at = `2026-12-17T09:00:${String(counter).padStart(2, '0')}.000Z`
  return {
    id: overrides.id ?? `b${counter}`,
    url: 'https://example.com/a',
    url_hash: 'a'.repeat(64),
    title: 'A',
    description: null,
    tag_keys: [],
    created_at: at,
    updated_at: at,
    last_opened_at: null,
    open_count: 0,
    deleted_at: null,
    ...overrides,
  }
}

function fixture() {
  return {
    types: [type('empty', 'Empty', 5), type('it', 'IT', 10), type('work', 'Work', 20)],
    tags: [
      tag('t1', 'it', 'llm'),
      tag('t2', 'it', 'old', { is_archived: true, merged_into: 'it:llm' }),
      tag('t3', 'work', 'papers'),
      tag('t4', 'it', 'unused'),
      tag('t5', 'it', 'gone', { is_archived: true }),
    ],
    bookmarks: [
      bookmark({ id: 'b1', title: 'A', tag_keys: ['it:llm'] }),
      bookmark({ id: 'b2', title: 'B', tag_keys: ['it:old'] }),
      bookmark({ id: 'b3', title: 'C', tag_keys: ['it:llm', 'work:papers'] }),
      bookmark({ id: 'b4', title: 'Untagged' }),
      bookmark({ id: 'b5', title: 'Archived only', tag_keys: ['it:gone'] }),
      bookmark({
        id: 'b6',
        title: 'Paper',
        description: 'A long read about layout.',
        tag_keys: ['work:papers'],
      }),
    ],
  }
}

test('a type is a group, a tag is an xs tile, a bookmark waits in the table', () => {
  const { groups, counts } = groupsFrom(fixture())

  assert.deepEqual(groups.map((group) => group.name), ['Untagged', 'IT', 'Work'])
  assert.equal(counts.links, 6)
  assert.equal(counts.tags, 2)

  const it = groups.find((group) => group.name === 'IT')
  assert.equal(it.aside, '1 tag · 3 links')
  assert.equal(it.tiles.length, 1)
  assert.equal(it.tiles[0].label, 'llm')
  assert.equal(it.tiles[0].size, 'xs')
  assert.equal(it.tiles[0].count, 3)
  assert.deepEqual(it.tiles[0].bookmarkIds, ['b1', 'b2', 'b3'])

  const work = groups.find((group) => group.name === 'Work')
  assert.equal(work.aside, '1 tag · 2 links')
  assert.deepEqual(work.tiles[0].bookmarkIds, ['b3', 'b6'])
})

test('tiles follow each tag’s sort_order, not its key', () => {
  const { groups } = groupsFrom({
    types: [type('it', 'IT', 10)],
    tags: [
      tag('z', 'it', 'zebra', { sort_order: 10 }),
      tag('a', 'it', 'alpha', { sort_order: 20 }),
    ],
    bookmarks: [
      bookmark({ tag_keys: ['it:zebra'] }),
      bookmark({ tag_keys: ['it:alpha'] }),
    ],
  })

  assert.deepEqual(
    groups[0].tiles.map((tile) => tile.label),
    ['zebra', 'alpha'],
  )
})

test('untagged, archived-only and unresolvable links land in the Untagged tile', () => {
  const { groups } = groupsFrom(fixture())
  const inbox = groups[0]

  assert.equal(inbox.kind, 'inbox')
  assert.equal(inbox.aside, '2 links')
  assert.equal(inbox.tiles.length, 1)
  assert.equal(inbox.tiles[0].label, 'untagged')
  assert.equal(inbox.tiles[0].kind, 'inbox')
  assert.equal(inbox.tiles[0].count, 2)
  assert.deepEqual(inbox.tiles[0].bookmarkIds, ['b4', 'b5'])
})

test('a tag with no live link makes no tile, and its type makes no group', () => {
  const { groups } = groupsFrom(fixture())
  const it = groups.find((group) => group.name === 'IT')
  assert.deepEqual(it.tiles.map((tile) => tile.label), ['llm'])

  const odd = groupsFrom({
    types: [type('it', 'IT', 10)],
    tags: [tag('t1', 'it', 'unused')],
    bookmarks: [],
  })
  assert.deepEqual(odd, { groups: [], counts: { links: 0, tags: 0 } })
})

test('merged keys resolve to the target tag, up to three hops', () => {
  const tags = [
    tag('t1', 'it', 'llm'),
    tag('t2', 'it', 'old', { is_archived: true, merged_into: 'it:llm' }),
    tag('t3', 'it', 'older', { is_archived: true, merged_into: 'it:old' }),
  ]
  const bookmarks = [bookmark({ id: 'chained', title: 'Chained', tag_keys: ['it:older'] })]
  const { groups, counts } = groupsFrom({
    types: [type('it', 'IT', 10)],
    tags,
    bookmarks,
  })

  assert.deepEqual(groups.map((group) => group.name), ['IT'])
  assert.equal(groups[0].tiles[0].label, 'llm')
  assert.equal(groups[0].tiles[0].count, 1)
  assert.equal(counts.tags, 1)
})

test('a store with only untagged links is a single Untagged group', () => {
  const { groups } = groupsFrom({
    types: [type('it', 'IT', 10)],
    tags: [tag('t1', 'it', 'llm')],
    bookmarks: [bookmark({ id: 'loose', title: 'Loose' })],
  })

  assert.deepEqual(groups.map((group) => group.name), ['Untagged'])
  assert.equal(groups[0].tiles[0].kind, 'inbox')
  assert.deepEqual(groups[0].tiles[0].bookmarkIds, ['loose'])
})

test('a tag whose type is gone does not hide its links', () => {
  const { groups } = groupsFrom({
    types: [type('it', 'IT', 10)],
    tags: [tag('t1', 'ghost', 'lost')],
    bookmarks: [bookmark({ id: 'orphan', title: 'Orphan', tag_keys: ['ghost:lost'] })],
  })

  assert.equal(groups[0].name, 'Untagged')
  assert.equal(groups[0].tiles[0].count, 1)
})

test('the tag label is shown with spaces, not hyphens', () => {
  const { groups } = groupsFrom({
    types: [type('reading', 'Reading', 10)],
    tags: [tag('t1', 'reading', 'long-reads')],
    bookmarks: [bookmark({ id: 'x', title: 'X', tag_keys: ['reading:long-reads'] })],
  })

  assert.equal(groups[0].tiles[0].label, 'long reads')
  assert.equal(groups[0].tiles[0].monogram, 'Lo')
})

test('a lane holds several type groups: four groups over three lanes read 2·1·1', () => {
  const groups = ['a', 'b', 'c', 'd'].map((id) => ({ id }))
  const lanes = lanesFor(groups, 3)

  assert.deepEqual(
    lanes.map((lane) => lane.items.map((item) => item.id)),
    [['a', 'b'], ['c'], ['d']],
  )
  assert.deepEqual(lanes.map((lane) => lane.name), [null, null, null])
})

test('lanes ask the viewport for its coverage tier, capped by the groups there are', () => {
  assert.equal(laneCountFor(390, 7), 2)
  assert.equal(laneCountFor(800, 7), 3)
  assert.equal(laneCountFor(1440, 7), 4)
  assert.equal(laneCountFor(1440, 2), 2)
  assert.equal(laneCountFor(1440, 0), 0)
})

test('lanesFrom keeps the Settings order: Untagged first, then types by sort order', () => {
  const { groups, lanes } = lanesFrom(fixture(), { laneCount: 3 })

  assert.deepEqual(groups.map((group) => group.name), ['Untagged', 'IT', 'Work'])
  assert.deepEqual(
    lanes.map((lane) => lane.items.map((item) => item.name)),
    [['Untagged'], ['IT'], ['Work']],
  )
})

test('a group order with two groups in one lane keeps the order on the board', () => {
  const { lanes } = lanesFrom(fixture(), { laneCount: 2 })
  assert.deepEqual(
    lanes.map((lane) => lane.items.map((item) => item.name)),
    [['Untagged', 'IT'], ['Work']],
  )
})

test('tombstones never paint: a deleted link is not on the board', () => {
  const { groups, counts } = groupsFrom({
    types: [type('it', 'IT', 10)],
    tags: [tag('t1', 'it', 'llm')],
    bookmarks: [
      bookmark({ id: 'live', title: 'Live', tag_keys: ['it:llm'] }),
      bookmark({ id: 'gone', title: 'Gone', tag_keys: ['it:llm'], deleted_at: '2026-12-17T10:00:00.000Z' }),
    ],
  })

  assert.equal(counts.links, 1)
  assert.deepEqual(groups[0].tiles[0].bookmarkIds, ['live'])
  assert.equal(groups.length, 1)
})
