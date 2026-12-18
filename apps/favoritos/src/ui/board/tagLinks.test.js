// The tag table's filter and sort. No DOM: the dialog asks for rows and paints
// them, and every rule about what "newest" or "most visited" means lives here.

import test from 'node:test'
import assert from 'node:assert/strict'
import { linkRows, rowFor } from './tagLinks.js'

const bookmark = (overrides = {}) => ({
  id: 'b1',
  url: 'https://example.com/a',
  title: 'A',
  description: null,
  tag_keys: [],
  created_at: '2026-12-17T09:00:00.000Z',
  updated_at: '2026-12-17T09:00:00.000Z',
  last_opened_at: null,
  open_count: 0,
  deleted_at: null,
  ...overrides,
})

const rows = [
  bookmark({
    id: 'b1',
    title: 'Zebra',
    url: 'https://zebra.example/a',
    description: 'Stripes and layout',
    created_at: '2026-12-01T09:00:00.000Z',
    open_count: 3,
    last_opened_at: '2026-12-17T10:00:00.000Z',
  }),
  bookmark({
    id: 'b2',
    title: 'Alpha',
    url: 'https://alpha.example/z',
    description: 'A first read',
    created_at: '2026-12-10T09:00:00.000Z',
    open_count: 9,
    last_opened_at: '2026-12-16T10:00:00.000Z',
  }),
  bookmark({
    id: 'b3',
    title: '',
    url: 'https://www.github.com/openai',
    description: '',
    created_at: '2026-12-18T09:00:00.000Z',
    open_count: 0,
  }),
]

test('a row carries the facts the table prints and sorts', () => {
  const row = rowFor(rows[2])
  assert.equal(row.name, 'github.com')
  assert.equal(row.domain, 'github.com')
  assert.equal(row.monogram, 'Gi')
  assert.equal(row.openCount, 0)
  assert.equal(row.addedLabel, '2026-12-18')
})

test('the default sort is Added, newest first', () => {
  assert.deepEqual(
    linkRows({ bookmarks: rows }).map((row) => row.id),
    ['b3', 'b2', 'b1'],
  )
})

test('the four columns sort both ways, with a stable tie-break', () => {
  assert.deepEqual(
    linkRows({ bookmarks: rows, sortKey: 'name', direction: 'asc' }).map((row) => row.name),
    ['Alpha', 'github.com', 'Zebra'],
  )
  assert.deepEqual(
    linkRows({ bookmarks: rows, sortKey: 'url', direction: 'desc' }).map((row) => row.id),
    ['b1', 'b3', 'b2'],
  )
  assert.deepEqual(
    linkRows({ bookmarks: rows, sortKey: 'visits', direction: 'desc' }).map((row) => row.id),
    ['b2', 'b1', 'b3'],
  )
  assert.deepEqual(
    linkRows({ bookmarks: rows, sortKey: 'added', direction: 'asc' }).map((row) => row.id),
    ['b1', 'b2', 'b3'],
  )
})

test('search looks at the name, the URL and the description', () => {
  assert.deepEqual(linkRows({ bookmarks: rows, query: 'stripes' }).map((row) => row.id), ['b1'])
  assert.deepEqual(linkRows({ bookmarks: rows, query: 'alpha.example' }).map((row) => row.id), ['b2'])
  assert.deepEqual(linkRows({ bookmarks: rows, query: 'github' }).map((row) => row.id), ['b3'])
  assert.deepEqual(linkRows({ bookmarks: rows, query: 'nothing here' }), [])
})

test('the table is limited to the tag tile it was opened from', () => {
  assert.deepEqual(
    linkRows({ bookmarks: rows, ids: ['b1', 'b3'] }).map((row) => row.id),
    ['b3', 'b1'],
  )
  assert.deepEqual(linkRows({ bookmarks: rows, ids: [] }), [])
})

test('a tombstone is not a row, even when its id is in the tile', () => {
  const withGone = [...rows, bookmark({ id: 'gone', title: 'Gone', deleted_at: '2026-12-17T10:00:00.000Z' })]
  assert.deepEqual(
    linkRows({ bookmarks: withGone, ids: ['gone', 'b1'] }).map((row) => row.id),
    ['b1'],
  )
})
