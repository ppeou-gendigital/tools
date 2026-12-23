// The named stores: names are the only path-like input, so the first tests are
// about what a name may not be. The rest are the contract Favoritos relies on:
// a stable stamp, a conditional write, and a rename that never leaves a
// half-written document behind.

import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { STORE_LIMIT, createStore, etagOf, isValidStoreName, parseIfMatch, stampOf } from './store.mjs'
import { HttpError } from './jobs.mjs'

function tempStore() {
  const dir = mkdtempSync(join(tmpdir(), 'local-ops-store-'))
  return { dir, store: createStore({ dir }) }
}

test('a name is a file name and nothing more', () => {
  for (const name of ['favoritos', 'a', 'notes-2', 'a'.repeat(41)]) {
    assert.equal(isValidStoreName(name), true, name)
  }
  for (const name of ['', 'A', 'notes.json', '../notes', 'a/b', '-x', 'x y', 'a'.repeat(42), null, 7]) {
    assert.equal(isValidStoreName(name), false, String(name))
  }
})

test('a bad name is a 400, not a path', () => {
  const { store } = tempStore()
  assert.throws(() => store.read('../notes'), (error) => error instanceof HttpError && error.status === 400)
  assert.throws(() => store.write('x/y', {}), (error) => error.status === 400)
})

test('a document round-trips and keeps its stamp', () => {
  const { dir, store } = tempStore()
  const saved = store.write('favoritos', { kind: 'favoritos-sync', document: { revision: 3 } })

  assert.equal(saved.name, 'favoritos')
  assert.equal(saved.stamp, stampOf(readFileSync(join(dir, 'favoritos.json'), 'utf8')))

  const first = store.read('favoritos')
  const second = store.read('favoritos')
  assert.deepEqual(JSON.parse(first.text), { kind: 'favoritos-sync', document: { revision: 3 } })
  assert.equal(first.stamp, second.stamp)
  assert.equal(first.bytes, Buffer.byteLength(first.text))
  assert.equal(first.text.endsWith('\n'), true)
})

test('a missing store reads as nothing, not an error', () => {
  const { store } = tempStore()
  assert.equal(store.read('favoritos'), null)
  assert.deepEqual(store.list(), [])
})

test('a matching if-match writes, a stale one is a 409 with the current stamp', () => {
  const { store } = tempStore()
  const first = store.write('notes', { n: 1 })

  const second = store.write('notes', { n: 2 }, { ifMatch: first.stamp })
  assert.notEqual(second.stamp, first.stamp)

  assert.throws(
    () => store.write('notes', { n: 3 }, { ifMatch: first.stamp }),
    (error) =>
      error instanceof HttpError &&
      error.status === 409 &&
      error.details.stamp === second.stamp,
  )
  assert.equal(JSON.parse(store.read('notes').text).n, 2)
})

test('if-match on a store that is not there reports no stamp rather than writing', () => {
  const { store } = tempStore()
  assert.throws(
    () => store.write('notes', { n: 1 }, { ifMatch: 'gone' }),
    (error) => error.status === 409 && error.details.stamp === null,
  )
  assert.equal(store.read('notes'), null)
})

test('an overwrite keeps the previous document as a backup', () => {
  const { dir, store } = tempStore()
  store.write('notes', { n: 1 })
  store.write('notes', { n: 2 })
  assert.deepEqual(JSON.parse(readFileSync(join(dir, 'notes.json.bak'), 'utf8')), { n: 1 })
})

test('a document past the limit is refused and the old one survives', () => {
  const { store } = tempStore()
  store.write('notes', { n: 1 })
  const big = { text: 'x'.repeat(STORE_LIMIT) }
  assert.throws(() => store.write('notes', big), (error) => error.status === 413)
  assert.deepEqual(JSON.parse(store.read('notes').text), { n: 1 })
})

test('list skips temp files, backups, and names it would refuse', () => {
  const { dir, store } = tempStore()
  store.write('zeta', { n: 1 })
  store.write('alpha', { n: 2 })
  writeFileSync(join(dir, 'alpha.json.42.tmp'), '{}')
  writeFileSync(join(dir, 'README.txt'), 'not a store')
  writeFileSync(join(dir, 'Upper.json'), '{}')

  assert.deepEqual(
    store.list().map((entry) => entry.name),
    ['alpha', 'zeta'],
  )
})

test('remove backs the file up and reports whether there was one', () => {
  const { dir, store } = tempStore()
  store.write('notes', { n: 1 })

  assert.equal(store.remove('notes'), true)
  assert.equal(store.remove('notes'), false)
  assert.deepEqual(readdirSync(dir).sort(), ['notes.json.bak'])
})

test('a failed conditional remove leaves the document in place', () => {
  const { store } = tempStore()
  store.write('notes', { n: 1 })
  assert.throws(() => store.remove('notes', { ifMatch: 'stale' }), (error) => error.status === 409)
  assert.notEqual(store.read('notes'), null)
})

test('an ETag is the quoted stamp and nothing else', () => {
  assert.equal(etagOf('abc'), '"abc"')
  assert.equal(etagOf(null), null)
})

test('if-match accepts the header shape the browser sends back', () => {
  const { store } = tempStore()
  const first = store.write('notes', { n: 1 })

  assert.equal(parseIfMatch(`"${first.stamp}"`), first.stamp)
  assert.equal(parseIfMatch(`W/"${first.stamp}"`), first.stamp)
  assert.equal(parseIfMatch('*'), '*')

  const second = store.write('notes', { n: 2 }, { ifMatch: `"${first.stamp}"` })
  assert.notEqual(second.stamp, first.stamp)

  assert.throws(
    () => store.write('other', { n: 1 }, { ifMatch: '*' }),
    (error) => error.status === 409,
  )
  assert.doesNotThrow(() => store.write('notes', { n: 3 }, { ifMatch: '*' }))
})
