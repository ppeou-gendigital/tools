// The type marks are Tabler icons, stored by name. The rules: names are unique
// and kebab, every entry has a component, the original names survive (a saved
// type may wear any of them), and the set is big enough to be useful.

import test from 'node:test'
import assert from 'node:assert/strict'
import { TYPE_ICONS, typeIconFor } from './typeIcons.js'

test('every name is unique, kebab-case and has a component', () => {
  assert.equal(new Set(TYPE_ICONS.map((entry) => entry.name)).size, TYPE_ICONS.length)
  for (const entry of TYPE_ICONS) {
    assert.match(entry.name, /^[a-z][a-z0-9-]*$/)
    assert.ok(entry.Icon, entry.name)
  }
})

test('the original names a saved type may already wear are still offered', () => {
  for (const name of [
    'server',
    'folders',
    'book',
    'tool',
    'star',
    'users',
    'map-pin',
    'building',
    'cpu',
    'briefcase',
    'globe',
    'flag',
    'heart',
    'layers',
    'tag',
    'inbox',
  ]) {
    assert.ok(typeIconFor(name), name)
  }
})

test('lookup returns the same component the list holds', () => {
  const entry = TYPE_ICONS.find((row) => row.name === 'briefcase')
  assert.equal(typeIconFor('briefcase'), entry.Icon)
  assert.equal(typeIconFor('not-a-real-icon'), null)
})

test('the set is worth calling a library', () => {
  assert.ok(TYPE_ICONS.length >= 100, String(TYPE_ICONS.length))
})
