// Record shapes in, board pieces out. No store, no DOM: the page reads once and
// this decides what the lanes hold.

import test from 'node:test'
import assert from 'node:assert/strict'
import { lanesFrom, tileFor } from './model.js'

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

test('a type is a lane, a tag is a group, a bookmark is a tile', () => {
  const { lanes, counts } = lanesFrom(fixture())

  assert.deepEqual(lanes.map((lane) => lane.name), ['Inbox', 'IT', 'Work'])
  assert.equal(counts.links, 6)
  assert.equal(counts.tags, 2)
})

test('the newest links lead each group', () => {
  const { lanes } = lanesFrom(fixture())
  const it = lanes.find((lane) => lane.name === 'IT')
  assert.deepEqual(it.items[0].tiles.map((tile) => tile.name), ['C', 'B', 'A'])
  assert.equal(it.items[0].name, 'llm')
  assert.equal(it.items[0].aside, '3 links')

  const work = lanes.find((lane) => lane.name === 'Work')
  assert.deepEqual(work.items[0].tiles.map((tile) => tile.name), ['Paper', 'C'])
})

test('untagged, archived-only and unresolvable links land in Inbox', () => {
  const { lanes } = lanesFrom(fixture())
  assert.deepEqual(lanes[0].items[0].tiles.map((tile) => tile.name), ['Archived only', 'Untagged'])
  assert.equal(lanes[0].items[0].name, null)
})

test('merged keys resolve to the target tag, up to three hops', () => {
  const tags = [
    tag('t1', 'it', 'llm'),
    tag('t2', 'it', 'old', { is_archived: true, merged_into: 'it:llm' }),
    tag('t3', 'it', 'older', { is_archived: true, merged_into: 'it:old' }),
  ]
  const bookmarks = [bookmark({ title: 'Chained', tag_keys: ['it:older'] })]
  const { lanes, counts } = lanesFrom({ types: [type('it', 'IT', 10)], tags, bookmarks })
  assert.deepEqual(lanes.map((lane) => lane.name), ['IT'])
  assert.deepEqual(lanes[0].items[0].tiles.map((tile) => tile.name), ['Chained'])
  assert.equal(counts.tags, 1)
})

test('empty tags and empty types make no lane', () => {
  const odd = {
    types: [type('it', 'IT', 10), type('work', 'Work', 20)],
    tags: [tag('t1', 'it', 'unused'), tag('t2', 'work', 'also-unused')],
    bookmarks: [],
  }
  assert.deepEqual(lanesFrom(odd), { lanes: [], counts: { links: 0, tags: 0 } })
})

test('a store with only untagged links is a single Inbox lane', () => {
  const { lanes } = lanesFrom({
    types: [type('it', 'IT', 10)],
    tags: [tag('t1', 'it', 'llm')],
    bookmarks: [bookmark({ title: 'Loose' })],
  })
  assert.deepEqual(lanes.map((lane) => lane.name), ['Inbox'])
  assert.deepEqual(lanes[0].items[0].tiles.map((tile) => tile.name), ['Loose'])
})

test('a tag whose type is gone does not hide its links', () => {
  const { lanes } = lanesFrom({
    types: [type('it', 'IT', 10)],
    tags: [tag('t1', 'ghost', 'lost')],
    bookmarks: [bookmark({ title: 'Orphan', tag_keys: ['ghost:lost'] })],
  })
  assert.equal(lanes[0].name, 'Inbox')
  assert.deepEqual(lanes[0].items[0].tiles.map((tile) => tile.name), ['Orphan'])
})

test('the tag label is shown with spaces, not hyphens', () => {
  const { lanes } = lanesFrom({
    types: [type('reading', 'Reading', 10)],
    tags: [tag('t1', 'reading', 'long-reads')],
    bookmarks: [bookmark({ title: 'X', tag_keys: ['reading:long-reads'] })],
  })
  assert.equal(lanes[0].items[0].name, 'long reads')
})

test('a description widens the tile and fills its content region', () => {
  const tile = tileFor(
    bookmark({
      title: 'Attention',
      description: 'Transformers, but readable.',
      url: 'https://arxiv.org/abs/1706.03762',
    }),
  )
  assert.equal(tile.size, '4x2')
  assert.equal(tile.content, 'Transformers, but readable.')
  assert.equal(tile.detail, 'arxiv.org')
  assert.equal(tile.monogram, 'At')
})

test('an untitled link shows its domain once and starts with a readable monogram', () => {
  const tile = tileFor(bookmark({ title: '', url: 'https://www.github.com/openai' }))
  assert.equal(tile.name, 'github.com')
  assert.equal(tile.detail, '')
  assert.equal(tile.monogram, 'Gi')
  assert.equal(tile.size, '2x2')
})

test('tombstones never paint: a deleted link is not on the board', () => {
  const { lanes, counts } = lanesFrom({
    types: [type('it', 'IT', 10)],
    tags: [tag('t1', 'it', 'llm')],
    bookmarks: [
      bookmark({ title: 'Live', tag_keys: ['it:llm'] }),
      bookmark({ title: 'Gone', tag_keys: ['it:llm'], deleted_at: '2026-12-17T10:00:00.000Z' }),
    ],
  })

  assert.equal(counts.links, 1)
  assert.deepEqual(lanes[0].items[0].tiles.map((tile) => tile.name), ['Live'])
  assert.equal(lanes.length, 1)
})
