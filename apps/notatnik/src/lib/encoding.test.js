import test from 'node:test'
import assert from 'node:assert/strict'
import {
  byteLength,
  decodeBytes,
  detectEncoding,
  encodeText,
  formatBytes,
  isBinary,
} from './encoding.js'

test('detects and strips a UTF-8 BOM', () => {
  const bytes = encodeText('hello', 'utf-8', true)
  assert.deepEqual([...bytes.slice(0, 3)], [0xef, 0xbb, 0xbf])
  assert.deepEqual(detectEncoding(bytes), { encoding: 'utf-8', bom: true })
  assert.equal(decodeBytes(bytes).text, 'hello')
})

test('round-trips UTF-16 LE and BE with BOMs', () => {
  for (const encoding of ['utf-16le', 'utf-16be']) {
    const bytes = encodeText('héllo ☃', encoding, true)
    assert.equal(detectEncoding(bytes).encoding, encoding)
    assert.equal(decodeBytes(bytes).text, 'héllo ☃')
  }
})

test('round-trips windows-1252 punctuation', () => {
  const text = '“quotes” – €5'
  const bytes = encodeText(text, 'windows-1252')
  const decoded = decodeBytes(bytes)
  assert.equal(decoded.encoding, 'windows-1252')
  assert.equal(decoded.text, text)
})

test('falls back to windows-1252 for invalid UTF-8', () => {
  const bytes = Uint8Array.from([0x63, 0x61, 0x66, 0xe9])
  assert.equal(detectEncoding(bytes).encoding, 'windows-1252')
  assert.equal(decodeBytes(bytes).text, 'café')
})

test('detects UTF-16 without a BOM by NUL placement', () => {
  const bytes = new Uint8Array([
    0x68, 0x00, 0x69, 0x00, 0x21, 0x00,
  ])
  assert.deepEqual(detectEncoding(bytes), { encoding: 'utf-16le', bom: false })
})

test('flags binary content and measures bytes', () => {
  assert.equal(isBinary(Uint8Array.from([0x61, 0, 0x62, 0])), true)
  assert.equal(isBinary(new TextEncoder().encode('plain text')), false)
  assert.equal(byteLength('é'), 2)
  assert.equal(byteLength('abc', 'windows-1252'), 3)
  assert.equal(formatBytes(2048), '2.0 KB')
})
