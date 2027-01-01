// The primitives everything else is built on. Known vectors, not round trips:
// a canonicalisation bug here would silently merge or split bookmarks.

import test from 'node:test'
import assert from 'node:assert/strict'
import { canonicalUrl, domainOf, parseUrl } from './url.js'
import { sha256Hex, isSha256Hex } from './hash.js'
import { counterUuidv7, isUuid, uuidv7 } from './ids.js'
import { coerceLabel, coerceTypeKey, isValidLabel, isValidTypeKey, slugify } from './slug.js'
import { buildKeyIndex, fullKeyOf, isFullKey, makeFullKey, normalizeKeys, parseFullKey, resolveThrough } from './fullKey.js'
import { stableStringify, sameValue, sortedUnique } from './stable.js'
import { addDays, isTimestamp, maxTs } from './time.js'
import { createTestClock } from '../fixtures/clock.js'

test('canonical URL: scheme, host, default port, trailing slash', () => {
  assert.equal(canonicalUrl('HTTPS://Example.COM:443'), 'https://example.com/')
  assert.equal(canonicalUrl('http://example.com:80/x/'), 'http://example.com/x')
  assert.equal(canonicalUrl('https://example.com:8443/x'), 'https://example.com:8443/x')
  assert.equal(canonicalUrl('https://example.com/x/'), 'https://example.com/x')
  assert.equal(canonicalUrl('https://example.com'), 'https://example.com/')
})

test('canonical URL: tracking parameters dropped, the rest sorted', () => {
  assert.equal(
    canonicalUrl('https://example.com/x?b=2&utm_source=news&a=1&fbclid=z'),
    'https://example.com/x?a=1&b=2',
  )
  assert.equal(canonicalUrl('https://example.com/x?a=1&a=2'), 'https://example.com/x?a=1&a=2')
  assert.equal(canonicalUrl('https://example.com/x?utm_medium=email'), 'https://example.com/x')
})

test('canonical URL: fragments kept, bare hash dropped, bare host assumed https', () => {
  assert.equal(canonicalUrl('https://example.com/x#part'), 'https://example.com/x#part')
  assert.equal(canonicalUrl('https://example.com/x#'), 'https://example.com/x')
  assert.equal(canonicalUrl('example.com/x'), 'https://example.com/x')
})

test('canonical URL: IDN hosts are punycoded, non-http refused', () => {
  assert.equal(canonicalUrl('https://bücher.example/x'), 'https://xn--bcher-kva.example/x')
  assert.equal(canonicalUrl('ftp://example.com/x'), null)
  assert.equal(canonicalUrl('javascript:alert(1)'), null)
  assert.equal(canonicalUrl(''), null)
  assert.equal(parseUrl('   '), null)
  assert.equal(domainOf('https://example.com/x'), 'example.com')
})

test('slug rules', () => {
  assert.equal(isValidTypeKey('technology'), true)
  assert.equal(isValidTypeKey('a'), false)
  assert.equal(isValidTypeKey('Technology'), false)
  assert.equal(isValidTypeKey('it ops'), false)
  assert.equal(isValidTypeKey('-it'), false)
  assert.equal(isValidLabel('llm'), true)
  assert.equal(isValidLabel('front-end'), true)
  assert.equal(isValidLabel('Front End'), false)

  assert.equal(slugify('Frontend / CSS'), 'frontend-css')
  assert.equal(slugify('Café'), 'cafe')
  assert.equal(slugify('  --Hello, World!  '), 'hello-world')
  assert.equal(coerceLabel('Front End'), 'front-end')
  assert.equal(coerceTypeKey('IT Ops'), 'it-ops')
})

test('full keys parse both ways', () => {
  assert.equal(makeFullKey('it', 'llm'), 'it:llm')
  assert.deepEqual(parseFullKey('technology:frontend'), { type_key: 'technology', label: 'frontend' })
  assert.equal(parseFullKey('technology'), null)
  assert.equal(parseFullKey('Technology:AI'), null)
  assert.equal(isFullKey('it:llm'), true)
  assert.equal(fullKeyOf({ type_key: 'project', label: 'favoritos' }), 'project:favoritos')
})

test('redirects resolve, stop after three hops, and refuse cycles', () => {
  const tag = (id, type_key, label, merged_into = null) => ({
    id,
    type_key,
    label,
    merged_into,
    is_archived: merged_into !== null,
    deleted_at: null,
  })
  const index = buildKeyIndex([
    tag('1', 'it', 'a', 'it:b'),
    tag('2', 'it', 'b', 'it:c'),
    tag('3', 'it', 'c'),
    tag('4', 'it', 'd', 'it:e'),
    tag('5', 'it', 'e', 'it:f'),
    tag('6', 'it', 'f', 'it:g'),
    tag('7', 'it', 'g', 'it:h'),
    tag('8', 'it', 'h'),
    tag('9', 'it', 'loop1', 'it:loop2'),
    tag('10', 'it', 'loop2', 'it:loop1'),
  ])

  assert.equal(resolveThrough('it:a', index).id, '3')
  assert.equal(resolveThrough('it:c', index).id, '3')
  assert.equal(resolveThrough('it:d', index), null)
  assert.equal(resolveThrough('it:loop1', index), null)
  assert.equal(resolveThrough('it:missing', index), null)

  assert.deepEqual(normalizeKeys(['it:a', 'it:c', 'it:nope'], index), {
    keys: ['it:c'],
    missing: ['it:nope'],
  })
})

test('sha256 matches the known vector', async () => {
  assert.equal(
    await sha256Hex('abc'),
    'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
  )
  assert.equal(isSha256Hex(await sha256Hex('')), true)
  assert.equal(isSha256Hex('abc'), false)
})

test('uuidv7 sorts by creation and has the right shape', () => {
  const clock = createTestClock('2026-12-17T09:00:00.000Z')
  const first = counterUuidv7(clock(), 1)
  clock.tick(1)
  const second = counterUuidv7(clock(), 2)

  assert.equal(isUuid(first), true)
  assert.equal(first.slice(14, 15), '7')
  assert.ok(first < second)

  const random = () => Uint8Array.from([0xaa, 0xbb, 0xcc, 0xdd, 0xee, 0xff, 0x11, 0x22, 0x33, 0x44])
  const id = uuidv7(new Date('2026-12-17T09:00:00.000Z'), random)
  assert.equal(isUuid(id), true)
  assert.equal(id.startsWith('01a2833a-d280-7aab-8bcc-'), true)
})

test('stable stringify is order independent', () => {
  assert.equal(stableStringify({ b: 1, a: [{ d: 2, c: 3 }] }), '{"a":[{"c":3,"d":2}],"b":1}')
  assert.equal(sameValue({ a: 1, b: 2 }, { b: 2, a: 1 }), true)
  assert.equal(sameValue([1, 2], [2, 1]), false)
  assert.deepEqual(sortedUnique(['b', 'a', 'b']), ['a', 'b'])
})

test('time helpers', () => {
  assert.equal(isTimestamp('2026-12-17T09:00:00.000Z'), true)
  assert.equal(isTimestamp('2026-12-17T09:00:00Z'), false)
  assert.equal(maxTs('2026-12-17T09:00:00.000Z', null), '2026-12-17T09:00:00.000Z')
  assert.equal(maxTs(null, null), null)
  assert.equal(addDays('2026-12-17T00:00:00.000Z', 181), '2027-06-16T00:00:00.000Z')
})
