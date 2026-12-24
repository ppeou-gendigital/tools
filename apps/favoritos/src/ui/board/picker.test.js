import test from 'node:test'
import assert from 'node:assert/strict'
import { planTags, tagChoices } from './picker.js'

const type = (key, name, sort_order = 100) => ({
  key,
  name,
  sort_order,
  icon: 'book',
  color_token: 'blue',
  deleted_at: null,
})

const tag = (type_key, label, extra = {}) => ({
  id: `tag-${type_key}-${label}`,
  type_key,
  label,
  is_archived: false,
  merged_into: null,
  deleted_at: null,
  ...extra,
})

const link = (id, tag_keys, extra = {}) => ({ id, url: `https://example.com/${id}`, tag_keys, deleted_at: null, ...extra })

test('choices follow the lane order and list labels alphabetically', () => {
  const groups = tagChoices({
    types: [type('read', 'Reading', 20), type('work', 'Work', 10)],
    tags: [tag('work', 'zebra'), tag('work', 'alpha'), tag('read', 'css')],
    bookmarks: [],
    selectedIds: [],
  })
  assert.equal(groups[0].icon, 'book')
  assert.deepEqual(
    groups.map((group) => [group.key, group.tags.map((row) => row.label)]),
    [
      ['work', ['alpha', 'zebra']],
      ['read', ['css']],
    ],
  )
})

test('a tag is checked when every selected link has it, mixed when some do', () => {
  const groups = tagChoices({
    types: [type('work', 'Work', 10)],
    tags: [tag('work', 'jira'), tag('work', 'css'), tag('work', 'ops')],
    bookmarks: [link('a', ['work:jira', 'work:css']), link('b', ['work:jira']), link('c', [])],
    selectedIds: ['a', 'b'],
  })
  const state = new Map(groups[0].tags.map((row) => [row.key, row.state]))
  assert.equal(state.get('work:jira'), 'all')
  assert.equal(state.get('work:css'), 'some')
  assert.equal(state.get('work:ops'), 'none')

  // The mixed chip shows "owned/total"; the others don't need a number.
  const owned = new Map(groups[0].tags.map((row) => [row.key, row.owned]))
  assert.equal(owned.get('work:jira'), 2)
  assert.equal(owned.get('work:css'), 1)
  assert.equal(owned.get('work:ops'), 0)
})

test('archived, merged and deleted tags are not offered', () => {
  const groups = tagChoices({
    types: [type('work', 'Work', 10)],
    tags: [
      tag('work', 'jira'),
      tag('work', 'old', { is_archived: true }),
      tag('work', 'merged', { merged_into: 'work:jira' }),
      tag('work', 'gone', { deleted_at: 'x' }),
    ],
    bookmarks: [link('a', [])],
    selectedIds: ['a'],
  })
  assert.deepEqual(groups[0].tags.map((row) => row.label), ['jira'])
})

test('with nothing selected every tag reads unchecked, never checked', () => {
  const groups = tagChoices({
    types: [type('work', 'Work', 10)],
    tags: [tag('work', 'jira')],
    bookmarks: [link('a', ['work:jira'])],
    selectedIds: [],
  })
  assert.equal(groups[0].tags[0].state, 'none')
})

test('a type with no assignable tags is left out', () => {
  const groups = tagChoices({
    types: [type('work', 'Work', 10), type('read', 'Reading', 20)],
    tags: [tag('read', 'css')],
    bookmarks: [],
    selectedIds: [],
  })
  assert.deepEqual(groups.map((group) => group.key), ['read'])
})

test('planTags adds, removes and leaves the untouched links alone', () => {
  const bookmarks = [
    link('a', ['work:jira']),
    link('b', ['work:jira', 'read:css']),
    link('c', ['read:css']),
  ]
  const plan = planTags({
    bookmarks,
    selectedIds: ['a', 'b'],
    adds: ['work:css'],
    removes: ['read:css'],
  })
  assert.deepEqual(plan, [
    { id: 'a', tag_keys: ['work:css', 'work:jira'] },
    { id: 'b', tag_keys: ['work:css', 'work:jira'] },
  ])
})

test('choices keep each tag’s authored order inside its type', () => {
  const groups = tagChoices({
    types: [type('work', 'Work', 10)],
    tags: [
      tag('work', 'zebra', { sort_order: 10 }),
      tag('work', 'alpha', { sort_order: 20 }),
    ],
  })

  assert.deepEqual(
    groups[0].tags.map((row) => row.label),
    ['zebra', 'alpha'],
  )
})

test('planTags writes nothing when the keys would not change', () => {
  const bookmarks = [link('a', ['work:jira'])]
  assert.deepEqual(
    planTags({ bookmarks, selectedIds: ['a'], adds: ['work:jira'], removes: [] }),
    [],
  )
  assert.deepEqual(
    planTags({ bookmarks, selectedIds: ['a'], adds: [], removes: ['read:css'] }),
    [],
  )
})

test('planTags skips unselected and deleted links', () => {
  const bookmarks = [link('a', []), link('b', []), link('c', [], { deleted_at: 'x' })]
  const plan = planTags({ bookmarks, selectedIds: ['a', 'c'], adds: ['work:jira'] })
  assert.deepEqual(plan.map((row) => row.id), ['a'])
})

test('removing one chip keeps a key the board is not showing', () => {
  // The row's × names one visible tag. An archived tag the link still carries
  // is not in the chip list, and must not be swept away with it.
  const bookmarks = [link('a', ['it:ai', 'work:old'])]
  const plan = planTags({ bookmarks, selectedIds: ['a'], removes: ['it:ai'] })
  assert.deepEqual(plan, [{ id: 'a', tag_keys: ['work:old'] }])
})
