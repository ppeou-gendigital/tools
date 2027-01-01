// The landing list's one row per link, its tags, and the three filters. Pure:
// build the board's groups first, exactly as the page does, so archived tags,
// merges and Untagged are part of the test rather than mocked away.

import test from 'node:test'
import assert from 'node:assert/strict'
import { groupsFrom } from './model.js'
import {
  TITLE_MAX,
  UNTAGGED,
  allLinksFrom,
  renamePatch,
  tagIndexFrom,
  visitLabel,
} from './allLinks.js'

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

const bookmark = (overrides = {}) => ({
  id: 'b',
  url: 'https://example.com/a',
  title: 'A',
  description: null,
  tag_keys: [],
  created_at: '2026-12-01T09:00:00.000Z',
  updated_at: '2026-12-01T09:00:00.000Z',
  last_opened_at: null,
  open_count: 0,
  deleted_at: null,
  ...overrides,
})

function fixture() {
  const records = {
    types: [type('it', 'IT', 10), type('work', 'Work', 20)],
    tags: [
      tag('t1', 'it', 'ai'),
      tag('t2', 'it', 'llm'),
      tag('t3', 'work', 'jira'),
      tag('t4', 'work', 'old', { is_archived: true }),
      tag('t5', 'it', 'unused'),
    ],
    bookmarks: [
      bookmark({
        id: 'b1',
        title: 'Alpha',
        url: 'https://alpha.example/a',
        tag_keys: ['it:ai'],
        created_at: '2026-12-01T09:00:00.000Z',
        open_count: 2,
        last_opened_at: '2026-12-10T09:00:00.000Z',
      }),
      bookmark({
        id: 'b2',
        title: 'Beta',
        url: 'https://beta.example/b',
        description: 'Layout notes for the stack',
        tag_keys: ['it:llm', 'work:jira'],
        created_at: '2026-12-03T09:00:00.000Z',
      }),
      bookmark({
        id: 'b3',
        title: '',
        url: 'https://www.github.com/openai',
        created_at: '2026-12-04T09:00:00.000Z',
        open_count: 9,
      }),
      bookmark({
        id: 'b5',
        title: 'Paper',
        url: 'https://paper.example/p',
        tag_keys: ['work:old'],
        created_at: '2026-12-05T09:00:00.000Z',
        open_count: 1,
      }),
      bookmark({
        id: 'b4',
        title: 'Gone',
        tag_keys: ['it:ai'],
        created_at: '2026-12-06T09:00:00.000Z',
        deleted_at: '2026-12-17T10:00:00.000Z',
      }),
    ],
  }
  return { ...records, groups: groupsFrom(records).groups }
}

const ids = (rows) => rows.map((row) => row.id)

test('a link is one row, even with several tags, and carries its tags', () => {
  const { rows, total, options } = allLinksFrom(fixture())

  assert.equal(total, 4)
  assert.deepEqual(ids(rows), ['b5', 'b3', 'b2', 'b1'])

  const beta = rows.find((row) => row.id === 'b2')
  assert.deepEqual(beta.tags.map((tag) => tag.key), ['it:llm', 'work:jira'])
  assert.equal(rows.filter((row) => row.id === 'b2').length, 1)

  assert.deepEqual(options.map((option) => option.key), ['it:ai', 'it:llm', 'work:jira'])
  assert.deepEqual(options.map((option) => option.typeName), ['IT', 'IT', 'Work'])
})

test('an archived-only tag reads as untagged, and the link is still listed', () => {
  const { rows } = allLinksFrom(fixture(), { tagKey: UNTAGGED })
  assert.deepEqual(ids(rows), ['b5', 'b3'])

  const paper = rows.find((row) => row.id === 'b5')
  assert.deepEqual(paper.tags, [])
})

test('the tag filter finds links with that tag, the type filter any tag in it', () => {
  const fixtureRecords = fixture()
  assert.deepEqual(ids(allLinksFrom(fixtureRecords, { tagKey: 'it:llm' }).rows), ['b2'])
  assert.deepEqual(ids(allLinksFrom(fixtureRecords, { typeKey: 'it' }).rows), ['b2', 'b1'])
  assert.deepEqual(ids(allLinksFrom(fixtureRecords, { typeKey: 'work' }).rows), ['b2'])
  assert.deepEqual(ids(allLinksFrom(fixtureRecords, { typeKey: 'work', tagKey: 'it:ai' }).rows), [])
})

test('search reads the name, URL, description and tags', () => {
  const records = fixture()
  assert.deepEqual(ids(allLinksFrom(records, { query: 'layout' }).rows), ['b2'])
  assert.deepEqual(ids(allLinksFrom(records, { query: 'github' }).rows), ['b3'])
  assert.deepEqual(ids(allLinksFrom(records, { query: 'alpha.example' }).rows), ['b1'])
  assert.deepEqual(ids(allLinksFrom(records, { query: 'it:ai' }).rows), ['b1'])
  assert.deepEqual(ids(allLinksFrom(records, { query: 'jira' }).rows), ['b2'])
  assert.deepEqual(ids(allLinksFrom(records, { query: 'work' }).rows), ['b2'])
  assert.deepEqual(ids(allLinksFrom(records, { query: 'nothing here' }).rows), [])
})

test('sorting covers the four keys and both directions', () => {
  const records = fixture()
  assert.deepEqual(
    ids(allLinksFrom(records, { sortKey: 'name', direction: 'asc' }).rows),
    ['b1', 'b2', 'b3', 'b5'],
  )
  assert.deepEqual(
    ids(allLinksFrom(records, { sortKey: 'visits', direction: 'desc' }).rows),
    ['b3', 'b1', 'b5', 'b2'],
  )
  assert.deepEqual(
    ids(allLinksFrom(records, { sortKey: 'added', direction: 'asc' }).rows),
    ['b1', 'b2', 'b3', 'b5'],
  )
})

test('the tag index has no entry for a tag with no live link', () => {
  const { groups } = fixture()
  const { byBookmark, options } = tagIndexFrom(groups)
  assert.equal(byBookmark.has('b3'), false)
  assert.equal(options.some((option) => option.key === 'it:unused'), false)
  assert.equal(options.some((option) => option.key === 'work:old'), false)
})

test('an empty store is an empty list, not an error', () => {
  assert.deepEqual(allLinksFrom({ groups: [], bookmarks: [] }), {
    rows: [],
    total: 0,
    options: [],
  })
})

test('the visits line reads like a sentence', () => {
  assert.equal(visitLabel(0), 'no visits')
  assert.equal(visitLabel(1), '1 visit')
  assert.equal(visitLabel(4), '4 visits')
})

test('a rename writes the trimmed title, and writes nothing when it is unchanged', () => {
  assert.deepEqual(renamePatch('Alpha', '  Alpha  '), null)
  assert.deepEqual(renamePatch('Alpha', 'Beta'), { title: 'Beta' })
  assert.deepEqual(renamePatch('Alpha', '   '), { title: '' })
  assert.deepEqual(renamePatch('', ''), null)
})

test('an empty draft is how a link goes back to its default name', () => {
  // The row falls back to the monogram and the domain, so clearing is a rename,
  // not a refusal to save.
  assert.deepEqual(renamePatch('Alpha', ''), { title: '' })
})

test('a rename is clamped the way the API clamps it', () => {
  const long = 'x'.repeat(TITLE_MAX + 40)
  assert.equal(renamePatch('', long).title.length, TITLE_MAX)
  assert.equal(renamePatch('', long).title, 'x'.repeat(TITLE_MAX))
})
