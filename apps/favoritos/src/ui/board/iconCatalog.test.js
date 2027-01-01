// The catalog search: name, category and alias matches, multi-word queries, and
// the cap that keeps a thousand hits from becoming a thousand buttons.

import test from 'node:test'
import assert from 'node:assert/strict'
import { filterCatalog } from './iconCatalog.js'

const catalog = {
  rocket: { svg: '<path d="M0 0" />', category: 'Map', tags: ['launch', 'startup', 'space'] },
  'rocket-off': { svg: '<path d="M0 0" />', category: 'Map', tags: ['launch'] },
  home: { svg: '<path d="M0 0" />', category: 'Buildings', tags: ['house'] },
  server: { svg: '<path d="M0 0" />', category: 'Devices', tags: ['data', 'hosting'] },
}

test('an empty query lists everything, capped', () => {
  assert.deepEqual(filterCatalog(catalog, '', 2), { shown: ['rocket', 'rocket-off'], total: 4 })
})

test('the name matches anywhere, case-insensitively', () => {
  assert.deepEqual(filterCatalog(catalog, 'ROCK').shown, ['rocket', 'rocket-off'])
})

test('aliases and categories are searchable too', () => {
  assert.deepEqual(filterCatalog(catalog, 'launch').shown, ['rocket', 'rocket-off'])
  assert.deepEqual(filterCatalog(catalog, 'house').shown, ['home'])
  assert.deepEqual(filterCatalog(catalog, 'devices').shown, ['server'])
})

test('every word has to match', () => {
  assert.deepEqual(filterCatalog(catalog, 'rocket space').shown, ['rocket'])
  assert.deepEqual(filterCatalog(catalog, 'rocket garage').shown, [])
})

test('the total counts all hits, the list stops at the limit', () => {
  const found = filterCatalog(catalog, 'launch', 1)
  assert.equal(found.total, 2)
  assert.deepEqual(found.shown, ['rocket'])
})

test('an unknown word is empty, not an error', () => {
  assert.deepEqual(filterCatalog(catalog, 'zzz'), { shown: [], total: 0 })
})
