import test from 'node:test'
import assert from 'node:assert/strict'
import { detectEol, eolLabel, finalNewline, normalizeEol } from './eol.js'

test('detects line endings and mixed files', () => {
  assert.deepEqual(detectEol('a\nb\nc').eol, 'lf')
  assert.equal(detectEol('a\r\nb\r\n').eol, 'crlf')
  assert.equal(detectEol('a\rb\r').eol, 'cr')
  assert.equal(detectEol('').eol, 'lf')
  const mixed = detectEol('a\r\nb\nc')
  assert.equal(mixed.mixed, true)
  assert.equal(eolLabel('crlf'), 'CRLF')
})

test('normalises in both directions', () => {
  assert.equal(normalizeEol('a\r\nb\rc'), 'a\nb\nc')
  assert.equal(normalizeEol('a\nb', 'crlf'), 'a\r\nb')
  assert.equal(normalizeEol('a\nb', 'cr'), 'a\rb')
  assert.equal(finalNewline('a\n'), true)
})
