import test from 'node:test'
import assert from 'node:assert/strict'
import { settingsFrom } from './settings.js'

const type = (key, name, sort_order = 100) => ({
  key,
  name,
  icon: 'book',
  color_token: 'blue',
  sort_order,
  updated_at: '2026-01-01T00:00:00.000Z',
  deleted_at: null,
})

const tag = (type_key, label, extra = {}) => ({
  id: `tag-${type_key}-${label}`,
  type_key,
  label,
  is_archived: false,
  merged_into: null,
  updated_at: '2026-01-01T00:00:00.000Z',
  deleted_at: null,
  ...extra,
})

const bookmark = (id, tag_keys, extra = {}) => ({
  id,
  url: `https://example.com/${id}`,
  tag_keys,
  deleted_at: null,
  ...extra,
})

test('types are ordered by sort_order, then key on a tie', () => {
  const { types } = settingsFrom({
    types: [type('tools', 'Tools', 30), type('work', 'Work', 10), type('abc', 'Abc'), type('read', 'Reading', 20)],
  })
  assert.deepEqual(
    types.map((row) => row.key),
    ['work', 'read', 'tools', 'abc'],
  )
})

test('a type counts every live tag, archived ones included', () => {
  const { types } = settingsFrom({
    types: [type('work', 'Work', 10), type('read', 'Reading', 20)],
    tags: [tag('work', 'jira'), tag('work', 'old', { is_archived: true }), tag('work', 'gone', { deleted_at: 'x' })],
  })
  assert.deepEqual(
    types.map((row) => [row.key, row.tagCount]),
    [
      ['work', 2],
      ['read', 0],
    ],
  )
})

test('live tags and archived tags are split, and neither lists deleted or merged', () => {
  const { tags, archived } = settingsFrom({
    types: [type('work', 'Work', 10)],
    tags: [
      tag('work', 'jira'),
      tag('work', 'css', { is_archived: true }),
      tag('work', 'old', { merged_into: 'work:jira' }),
      tag('work', 'dead', { deleted_at: 'x' }),
    ],
  })
  assert.deepEqual(tags.map((row) => row.key), ['work:jira'])
  assert.deepEqual(archived.map((row) => row.key), ['work:css'])
})

test('an archived tag reports the links that still point at it', () => {
  const { archived } = settingsFrom({
    types: [type('read', 'Reading', 10)],
    tags: [tag('read', 'css', { is_archived: true })],
    bookmarks: [
      bookmark('a', ['read:css']),
      bookmark('b', ['read:css', 'read:css']),
      bookmark('c', ['other:x']),
      bookmark('d', ['read:css'], { deleted_at: 'x' }),
    ],
  })
  assert.equal(archived.length, 1)
  assert.equal(archived[0].linkCount, 2)
})

test('a merged or deleted bookmark does not count toward a tag', () => {
  const { tags } = settingsFrom({
    types: [type('work', 'Work', 10)],
    tags: [tag('work', 'jira')],
    bookmarks: [bookmark('a', ['work:jira']), bookmark('b', ['work:jira'], { deleted_at: 'x' })],
  })
  assert.equal(tags[0].linkCount, 1)
})

test('tags keep their authored order inside a type', () => {
  const { tags } = settingsFrom({
    types: [type('it', 'IT', 10), type('read', 'Reading', 20)],
    tags: [
      tag('it', 'zebra', { sort_order: 20 }),
      tag('it', 'alpha', { sort_order: 10 }),
      tag('it', 'manual'),
      tag('read', 'html', { sort_order: 20 }),
      tag('read', 'css', { sort_order: 10 }),
    ],
  })

  // `manual` has no sort_order: a tag from before order existed reads as 0 and
  // sorts by label, which is the alphabetical order the board used to show.
  assert.deepEqual(
    tags.map((row) => row.key),
    ['it:manual', 'it:alpha', 'it:zebra', 'read:css', 'read:html'],
  )
})

test('archived tags keep the same order as the live ones', () => {
  const { archived } = settingsFrom({
    types: [type('it', 'IT', 10)],
    tags: [
      tag('it', 'zebra', { is_archived: true, sort_order: 20 }),
      tag('it', 'alpha', { is_archived: true, sort_order: 10 }),
    ],
  })

  assert.deepEqual(archived.map((row) => row.key), ['it:alpha', 'it:zebra'])
})

test('rows carry the type name and fall back to its key', () => {
  const { tags } = settingsFrom({
    types: [type('work', 'Work', 10)],
    tags: [tag('work', 'jira'), tag('ghost', 'lost')],
  })
  const byKey = new Map(tags.map((row) => [row.key, row]))
  assert.equal(byKey.get('work:jira').typeName, 'Work')
  assert.equal(byKey.get('ghost:lost').typeName, 'ghost')
})

test('an empty store is an empty settings, not a crash', () => {
  assert.deepEqual(settingsFrom({}), { types: [], tags: [], archived: [] })
  assert.deepEqual(settingsFrom(), { types: [], tags: [], archived: [] })
})
