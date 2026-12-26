import test from 'node:test'
import assert from 'node:assert/strict'
import { createDiffOverride, mapChanges, normalizeForDiff, normalizedDiff } from './diffmap.js'

test('normalisation drops whitespace and maps positions back', () => {
  const { text, map } = normalizeForDiff('a b\nc', { ignoreWhitespace: true })
  assert.equal(text, 'abc')
  assert.deepEqual(map, [0, 2, 4, 5])
})

test('case folding keeps a one-to-one map', () => {
  const { text, map } = normalizeForDiff('AbC', { ignoreCase: true })
  assert.equal(text, 'abc')
  assert.deepEqual(map, [0, 1, 2, 3])
})

test('whitespace-only differences collapse to no changes', () => {
  assert.equal(normalizedDiff('const x = 1;\n', 'const  x=1;\n', { ignoreWhitespace: true }).length, 0)
  assert.equal(normalizedDiff('ABC', 'abc', { ignoreCase: true }).length, 0)
  assert.ok(normalizedDiff('a b', 'a  b', {}).length > 0)
})

test('insertions keep valid original positions', () => {
  const changes = normalizedDiff('abc', 'abXc', {})
  assert.equal(changes.length, 1)
  const [change] = changes
  assert.equal(change.fromA, 2)
  assert.equal(change.toA, 2)
  assert.equal(change.fromB, 2)
  assert.equal(change.toB, 3)
})

test('the override is only installed when an option is active', () => {
  assert.equal(createDiffOverride({}), undefined)
  assert.equal(typeof createDiffOverride({ ignoreWhitespace: true }), 'function')
})

test('mapped changes stay inside both original documents', () => {
  const a = 'one  two\nthree\n'
  const b = 'one two\nTHREE\nfour\n'
  const changes = normalizedDiff(a, b, { ignoreWhitespace: true, ignoreCase: true })
  for (const change of changes) {
    assert.ok(change.fromA >= 0 && change.toA <= a.length)
    assert.ok(change.fromB >= 0 && change.toB <= b.length)
    assert.ok(change.fromA <= change.toA)
    assert.ok(change.fromB <= change.toB)
  }
  assert.ok(changes.length > 0)
})

test('mapChanges preserves monotonic order', () => {
  const mapped = mapChanges(
    [{ fromA: 1, toA: 2, fromB: 1, toB: 2 }],
    [0, 2, 4],
    [0, 3, 6],
  )
  assert.deepEqual(mapped, [{ fromA: 2, toA: 4, fromB: 3, toB: 6 }])
})
