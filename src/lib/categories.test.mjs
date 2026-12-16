import test from 'node:test'
import assert from 'node:assert/strict'
import { filterWidgets, matchesCategory, normalizeSelection } from './categories.js'

const state = {
  services: [
    { id: 'aem-author', category: 'AEM' },
    { id: 'aem-publish', category: 'AEM' },
  ],
  launchers: [
    { id: 'chrome-dev', category: 'Browsers' },
    { id: 'opera', category: 'Browsers' },
  ],
  actions: [{ id: 'demo-etl', category: 'Actions' }],
}

test('no selection shows every widget', () => {
  const result = filterWidgets(state, [])
  assert.equal(result.services.length, 2)
  assert.equal(result.launchers.length, 2)
  assert.equal(result.actions.length, 1)
  assert.equal(result.empty, false)
  assert.equal(result.shown, result.total)
})

test('one category keeps only its own widgets', () => {
  const result = filterWidgets(state, ['AEM'])
  assert.deepEqual(
    result.services.map((entry) => entry.id),
    ['aem-author', 'aem-publish'],
  )
  assert.equal(result.launchers.length, 0)
  assert.equal(result.actions.length, 0)
})

test('several categories combine', () => {
  const result = filterWidgets(state, ['Browsers', 'Actions'])
  assert.equal(result.services.length, 0)
  assert.equal(result.launchers.length, 2)
  assert.equal(result.actions.length, 1)
  assert.equal(result.empty, false)
})

test('a lane keeps the tiles that match and drops the rest', () => {
  const mixed = {
    ...state,
    launchers: [
      { id: 'chrome-dev', category: 'Chrome' },
      { id: 'opera', category: 'Browsers' },
    ],
  }
  const result = filterWidgets(mixed, ['Browsers'])
  assert.deepEqual(
    result.launchers.map((entry) => entry.id),
    ['opera'],
  )
})

test('a selection that hides everything is empty, not blank-with-no-reason', () => {
  const result = filterWidgets(state, ['Nothing'])
  assert.equal(result.shown, 0)
  assert.equal(result.empty, true)
})

test('widgets without a category fall back to Other', () => {
  assert.equal(matchesCategory({}, ['Other']), true)
  assert.equal(matchesCategory({}, ['AEM']), false)
})

test('stale saved categories are dropped, known ones stay', () => {
  const categories = ['AEM', 'Browsers', 'Actions']
  assert.deepEqual(normalizeSelection(['AEM', 'Gone', 42, null], categories), ['AEM'])
  assert.deepEqual(normalizeSelection(null, categories), [])
  assert.deepEqual(normalizeSelection(['Old'], categories), [])
})
