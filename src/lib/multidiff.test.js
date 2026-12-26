import test from 'node:test'
import assert from 'node:assert/strict'
import {
  buildMultiDiff,
  MAX_COMPARE_SOURCES,
  normalizeLine,
  splitLines,
} from './multidiff.js'

test('splits lines without a phantom trailing line', () => {
  assert.deepEqual(splitLines('a\nb\n'), [
    { text: 'a', number: 1 },
    { text: 'b', number: 2 },
  ])
  assert.deepEqual(splitLines(''), [])
  assert.deepEqual(splitLines('\n'), [{ text: '', number: 1 }])
  assert.deepEqual(splitLines('a\r\nb'), [
    { text: 'a', number: 1 },
    { text: 'b', number: 2 },
  ])
})

test('normalises whitespace and case for comparison', () => {
  assert.equal(normalizeLine('  a  b  ', { ignoreWhitespace: true }), 'ab')
  assert.equal(normalizeLine('AbC', { ignoreCase: true }), 'abc')
  assert.equal(normalizeLine(' a', {}), ' a')
})

test('aligns a replacement across three files', () => {
  const diff = buildMultiDiff({
    sources: [{ text: 'a\nb\nc\n' }, { text: 'a\nB\nc\n' }, { text: 'a\nb\nc\n' }],
    referenceIndex: 0,
  })
  assert.equal(diff.rows.length, 3)
  assert.equal(diff.rows[1].changed, true)
  assert.equal(diff.rows[0].changed, false)
  assert.deepEqual(diff.chunks, [{ start: 1, end: 1 }])
  assert.equal(diff.panes[1].lines[1], 'B')
})

test('aligns insertions as shared rows', () => {
  const diff = buildMultiDiff({
    sources: [{ text: 'a\nc\n' }, { text: 'a\nb\nc\n' }, { text: 'a\nx\nc\n' }],
    referenceIndex: 0,
  })
  assert.equal(diff.rows.length, 3)
  assert.equal(diff.rows[1].kind, 'insert')
  assert.equal(diff.rows[1].cells[0].missing, true)
  assert.equal(diff.rows[1].cells[1].text, 'b')
  assert.equal(diff.rows[1].cells[2].text, 'x')
  assert.equal(diff.panes[0].numbers[1], null)
  assert.equal(diff.panes[1].numbers[1], 2)
})

test('aligns deletions and extra inserted lines', () => {
  const diff = buildMultiDiff({
    sources: [{ text: 'a\nb\nc\n' }, { text: 'a\nc\n' }],
    referenceIndex: 0,
  })
  assert.equal(diff.rows[1].cells[1].missing, true)
  assert.equal(diff.rows[2].cells[1].text, 'c')
  assert.equal(diff.chunks.length, 1)
})

test('supports changing the reference column', () => {
  const sources = [{ text: 'a\nb\n' }, { text: 'a\nB\n' }, { text: 'a\nb\n' }]
  const first = buildMultiDiff({ sources, referenceIndex: 0 })
  const second = buildMultiDiff({ sources, referenceIndex: 1 })
  assert.equal(first.chunks.length, 1)
  assert.equal(second.chunks.length, 1)
  assert.equal(second.referenceIndex, 1)
  assert.equal(second.rows[1].cells[1].changed, false)
  assert.equal(second.rows[1].cells[0].changed, true)
})

test('ignore whitespace and case removes trivial changes', () => {
  const sources = [{ text: 'const x = 1\n' }, { text: '  CONST   x=1  \n' }]
  assert.equal(buildMultiDiff({ sources }).chunks.length, 1)
  assert.equal(
    buildMultiDiff({ sources, ignoreWhitespace: true, ignoreCase: true }).chunks.length,
    0,
  )
})

test('caps sources and validates the minimum', () => {
  assert.equal(MAX_COMPARE_SOURCES, 4)
  assert.throws(() => buildMultiDiff({ sources: [{ text: 'a' }] }))
  assert.throws(() =>
    buildMultiDiff({ sources: [{ text: 'a' }, { text: 'b' }, { text: 'c' }, { text: 'd' }, { text: 'e' }] }),
  )
})

test('aligns four sources with one reference', () => {
  const diff = buildMultiDiff({
    sources: [
      { text: 'a\nb\n' },
      { text: 'a\nb\n' },
      { text: 'a\nB\n' },
      { text: 'a\nb\nc\n' },
    ],
    referenceIndex: 2,
  })
  assert.equal(diff.panes.length, 4)
  assert.equal(diff.rows.length, 3)
  assert.equal(diff.referenceIndex, 2)
  assert.equal(diff.rows[1].cells[2].text, 'B')
  assert.equal(diff.rows[1].changed, true)
  assert.equal(diff.rows[2].cells[3].text, 'c')
})

test('makes separate chunks around unchanged lines', () => {
  const diff = buildMultiDiff({
    sources: [{ text: 'one\nsame\nsame\nlast\n' }, { text: 'ONE\nsame\nsame\nLAST\n' }],
  })
  assert.deepEqual(diff.chunks, [
    { start: 0, end: 0 },
    { start: 3, end: 3 },
  ])
})
