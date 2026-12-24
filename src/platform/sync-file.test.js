// The envelope around the document: what it carries, and what it refuses.

import test from 'node:test'
import assert from 'node:assert/strict'
import {
  SYNC_KIND,
  SYNC_VERSION,
  SyncFileError,
  documentCounts,
  unwrapDocument,
  wrapDocument,
} from './sync-file.js'

const DOCUMENT = {
  schema_version: '1.0.0',
  revision: 7,
  updated_at: '2026-12-20T10:00:00.000Z',
  types: { 'type-1': { id: 'type-1', key: 'read', name: 'Read' } },
  tags: {
    'tag-1': { id: 'tag-1', type_key: 'read', key: 'css', deleted_at: null },
    'tag-2': { id: 'tag-2', type_key: 'read', key: 'gone', deleted_at: '2026-12-01T00:00:00.000Z' },
  },
  bookmarks: {
    'link-1': { id: 'link-1', url: 'https://example.com/', deleted_at: null },
    'link-2': { id: 'link-2', url: 'https://example.org/', deleted_at: '2026-12-01T00:00:00.000Z' },
  },
}

test('a wrapped document round-trips with its revision', () => {
  const text = wrapDocument(DOCUMENT, { now: '2026-12-23T00:00:00.000Z' })
  const parsed = JSON.parse(text)
  assert.equal(parsed.kind, SYNC_KIND)
  assert.equal(parsed.version, SYNC_VERSION)
  assert.equal(parsed.uploaded_at, '2026-12-23T00:00:00.000Z')
  assert.equal(parsed.revision, 7)

  const back = unwrapDocument(text)
  assert.equal(back.revision, 7)
  assert.equal(back.uploadedAt, '2026-12-23T00:00:00.000Z')
  assert.deepEqual(back.document, DOCUMENT)
})

test('anything that is not our envelope is refused by name', () => {
  assert.throws(() => unwrapDocument('not json'), SyncFileError)
  assert.throws(() => unwrapDocument('{"kind":"other","version":1,"document":{}}'), /not a Favoritos/)
  assert.throws(
    () => unwrapDocument(`{"kind":"${SYNC_KIND}","version":99,"document":{}}`),
    /uses version 99/,
  )
  assert.throws(() => unwrapDocument(`{"kind":"${SYNC_KIND}","version":1}`), /no document/)
})

test('counts leave tombstones out', () => {
  assert.deepEqual(documentCounts(DOCUMENT), { links: 1, tags: 1, types: 1 })
  assert.deepEqual(documentCounts(null), { links: 0, tags: 0, types: 0 })
})
