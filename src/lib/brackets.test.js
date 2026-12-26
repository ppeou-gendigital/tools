import test from 'node:test'
import assert from 'node:assert/strict'
import { findEmptyPairAt } from './brackets.js'

test('finds empty bracket and quote pairs around a position', () => {
  assert.deepEqual(findEmptyPairAt('{}', 0), { from: 0, to: 1, inside: 1 })
  assert.deepEqual(findEmptyPairAt('{}', 1), { from: 0, to: 1, inside: 1 })
  assert.deepEqual(findEmptyPairAt('{}', 2), { from: 0, to: 1, inside: 1 })
  assert.deepEqual(findEmptyPairAt('a[]b', 2), { from: 1, to: 2, inside: 2 })
  assert.deepEqual(findEmptyPairAt('("")', 2), { from: 1, to: 2, inside: 2 })
  assert.deepEqual(findEmptyPairAt('``', 1), { from: 0, to: 1, inside: 1 })
})

test('ignores non-empty or mismatched pairs', () => {
  assert.equal(findEmptyPairAt('{ }', 1), null)
  assert.equal(findEmptyPairAt('{a}', 1), null)
  assert.equal(findEmptyPairAt('{]', 0), null)
  assert.equal(findEmptyPairAt('abc', 1), null)
  assert.equal(findEmptyPairAt('', 0), null)
})
