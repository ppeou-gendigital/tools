import test from 'node:test'
import assert from 'node:assert/strict'
import {
  addLineNumbers,
  base64Decode,
  base64Encode,
  changeCase,
  joinLines,
  jsonMinify,
  jsonPretty,
  jsonSortKeys,
  removeBlankLines,
  removeLineNumbers,
  sortLines,
  spacesToTabs,
  stats,
  tabsToSpaces,
  trimTrailing,
  uniqueLines,
  urlDecode,
  urlEncode,
} from './textops.js'

test('sorts lines in all modes', () => {
  assert.equal(sortLines('b\na\nc'), 'a\nb\nc')
  assert.equal(sortLines('b\na', { descending: true }), 'b\na')
  assert.equal(sortLines('10\n2\n1', { numeric: true }), '1\n2\n10')
  assert.equal(sortLines('b\nA\na', { caseSensitive: false }), 'A\na\nb')
})

test('removes duplicate, blank and trailing whitespace lines', () => {
  assert.equal(uniqueLines('a\nb\na'), 'a\nb')
  assert.equal(removeBlankLines('a\n\n b \n\nc'), 'a\n b \nc')
  assert.equal(trimTrailing('a   \nb\t\t'), 'a\nb')
})

test('converts tabs and spaces', () => {
  assert.equal(tabsToSpaces('\ta', 4), '    a')
  assert.equal(spacesToTabs('    a', 4), '\ta')
})

test('changes case and builds identifiers', () => {
  assert.equal(changeCase('hello world', 'title'), 'Hello World')
  assert.equal(changeCase('helloWorld', 'snake'), 'hello_world')
  assert.equal(changeCase('hello-world', 'camel'), 'helloWorld')
  assert.equal(changeCase('hello world', 'pascal'), 'HelloWorld')
})

test('handles line numbers and joins', () => {
  const numbered = addLineNumbers('a\nb')
  assert.equal(numbered, '1: a\n2: b')
  assert.equal(removeLineNumbers(numbered), 'a\nb')
  assert.equal(joinLines('a\n\nb'), 'a b')
})

test('formats, minifies and sorts JSON', () => {
  assert.equal(jsonMinify('{ "a": 1 }'), '{"a":1}')
  assert.equal(jsonPretty('{"a":1}'), '{\n  "a": 1\n}\n')
  assert.equal(jsonSortKeys('{"b":2,"a":1}', 0), '{"a":1,"b":2}\n')
  assert.throws(() => jsonMinify('{nope}'))
})

test('encodes base64 and URLs with unicode', () => {
  assert.equal(base64Encode('héllo'), 'aMOpbGxv')
  assert.equal(base64Decode('aMOpbGxv'), 'héllo')
  assert.equal(urlDecode(urlEncode('a b/c')), 'a b/c')
})

test('reports document statistics', () => {
  assert.deepEqual(stats('a b\nc'), { lines: 2, words: 3, chars: 5, bytes: 5 })
})
