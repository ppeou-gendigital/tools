import test from 'node:test'
import assert from 'node:assert/strict'
import {
  buildSearchRegex,
  fileIncluded,
  findMatches,
  parseGlobList,
} from './search.js'

test('builds literal, case-insensitive and whole-word searches', () => {
  assert.equal(buildSearchRegex('a.b').test('a.b'), true)
  assert.equal(buildSearchRegex('a.b').test('axb'), false)
  assert.equal(buildSearchRegex('Foo', { caseSensitive: true }).test('foo'), false)
  assert.equal(buildSearchRegex('Foo', { caseSensitive: false }).test('foo'), true)
  assert.equal(buildSearchRegex('cat', { wholeWord: true }).test('concatenate'), false)
  assert.equal(buildSearchRegex('cat', { wholeWord: true }).test('a cat!'), true)
  assert.equal(buildSearchRegex('a+', { regex: true }).test('aaa'), true)
  assert.throws(() => buildSearchRegex('(', { regex: true }))
})

test('findMatches reports line, column and preview', () => {
  const text = 'alpha\nbeta needle\nneedle two\n'
  const matches = findMatches(text, /needle/g)
  assert.equal(matches.length, 2)
  assert.equal(matches[0].line, 2)
  assert.equal(matches[0].column, 6)
  assert.equal(matches[0].preview, 'beta needle')
  assert.equal(matches[1].line, 3)
})

test('caps matches per file', () => {
  const text = 'x '.repeat(20)
  assert.equal(findMatches(text, /x/g, { maxMatches: 5 }).length, 5)
})

test('include/exclude globs match nested basenames', () => {
  assert.equal(fileIncluded('src/app.js', ['*.js']), true)
  assert.equal(fileIncluded('src/app.ts', ['*.js']), false)
  assert.equal(fileIncluded('src/app.js', [], ['*.test.js']), true)
  assert.equal(fileIncluded('src/app.test.js', [], ['*.test.js']), false)
  assert.equal(fileIncluded('src/lib/app.js', ['src/**/*.js']), true)
})

test('parses comma and newline separated glob lists', () => {
  assert.deepEqual(parseGlobList('*.js, src/**\n*.md'), ['*.js', 'src/**', '*.md'])
})
