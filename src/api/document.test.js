// Document import and export: the same bytes in, the same bytes out, and the
// repairs an older or hand-edited file needs before it is allowed in.

import test from 'node:test'
import assert from 'node:assert/strict'
import { createTestApi } from './fixtures/api.js'
import { CODES } from '../shared/errors.js'

async function populated() {
  const { api, clock } = createTestApi()
  await api.types.create({ key: 'it', name: 'IT', icon: 'server', color_token: 'cyan', sort_order: 10 })
  await api.types.create({ key: 'project', name: 'Project', icon: 'folders', color_token: 'orange', sort_order: 20 })
  await api.tags.create({ type_key: 'it', label: 'llm' })
  await api.tags.create({ type_key: 'project', label: 'favoritos' })
  await api.bookmarks.save({ url: 'https://example.com/a', title: 'A', tag_keys: ['it:llm', 'project:favoritos'] })
  clock.tick()
  const gone = await api.bookmarks.save({ url: 'https://example.com/b', title: 'B' })
  await api.bookmarks.delete(gone.bookmark.id)
  return { api, clock }
}

test('export, import into a fresh store, export again: identical bytes', async () => {
  const { api } = await populated()
  const doc = await api.document.toDocument()

  const fresh = createTestApi().api
  await fresh.document.importDocument(doc)
  const again = await fresh.document.toDocument()

  assert.deepEqual(again, doc)
  assert.equal(again.revision, doc.revision)
  assert.equal(again.updated_at, doc.updated_at)
  // the tombstone survives the round trip
  assert.equal(Object.values(again.bookmarks).filter((bookmark) => bookmark.deleted_at).length, 1)
})

test('a wrong url_hash is recomputed, not trusted', async () => {
  const { api } = await populated()
  const doc = await api.document.toDocument()
  const id = Object.keys(doc.bookmarks)[0]
  const expected = doc.bookmarks[id].url_hash
  doc.bookmarks[id].url_hash = 'f'.repeat(64)

  const fresh = createTestApi().api
  const result = await fresh.document.importDocument(doc)

  assert.equal((await fresh.document.toDocument()).bookmarks[id].url_hash, expected)
  assert.ok(result.repairs.some((repair) => repair.code === 'url_hash'))
})

test('a dangling tag key is dropped on import, or refuses the file without repair', async () => {
  const { api } = await populated()
  const doc = await api.document.toDocument()
  const id = Object.keys(doc.bookmarks)[0]
  doc.bookmarks[id].tag_keys = [...doc.bookmarks[id].tag_keys, 'it:nope']

  const repaired = await createTestApi().api.document.importDocument(doc)
  assert.ok(repaired.repairs.some((repair) => repair.code === 'unresolved_tag_key'))

  const fresh = createTestApi().api
  const freshDoc = await api.document.toDocument()
  freshDoc.bookmarks[id].tag_keys = [...freshDoc.bookmarks[id].tag_keys, 'it:nope']
  await assert.rejects(
    () => fresh.document.importDocument(freshDoc, { repair: false }),
    (error) => error.code === CODES.DOCUMENT_INVALID && error.details.some((detail) => detail.code === 'unresolved_tag_key'),
  )
  assert.equal(Object.keys((await fresh.document.toDocument()).bookmarks).length, 0)
})

test('a tag whose type no longer exists is dropped with its references', async () => {
  const { api } = await populated()
  const doc = await api.document.toDocument()
  delete doc.types.it

  const fresh = createTestApi().api
  const result = await fresh.document.importDocument(doc)
  const imported = await fresh.document.toDocument()

  assert.equal(Object.values(imported.tags).some((tag) => tag.type_key === 'it'), false)
  for (const bookmark of Object.values(imported.bookmarks)) {
    assert.equal(bookmark.tag_keys.some((key) => key.startsWith('it:')), false)
  }
  assert.ok(result.repairs.some((repair) => repair.code === 'unknown_type'))
})

test('importing over local data moves the revision forward', async () => {
  const { api } = await populated()
  const revision = await api.document.revision()
  const doc = await api.document.toDocument()
  doc.revision = 0
  doc.bookmarks[Object.keys(doc.bookmarks)[0]].title = 'From the file'

  await api.document.importDocument(doc)
  assert.equal(await api.document.revision(), revision + 1)
  assert.equal(
    Object.values((await api.document.toDocument()).bookmarks).some(
      (bookmark) => bookmark.title === 'From the file',
    ),
    true,
  )
})

test('a newer schema version is refused outright', async () => {
  const { api } = await populated()
  const doc = await api.document.toDocument()
  doc.schema_version = '9.0.0'

  await assert.rejects(
    () => createTestApi().api.document.importDocument(doc),
    (error) => error.code === CODES.SCHEMA_UNSUPPORTED,
  )
})

test('check reports what an import would do without writing', async () => {
  const { api } = await populated()
  const doc = await api.document.toDocument()
  doc.bookmarks[Object.keys(doc.bookmarks)[0]].url_hash = 'f'.repeat(64)

  const fresh = createTestApi()
  const report = await fresh.api.document.check(doc)

  assert.equal(report.ok, true)
  assert.ok(report.repairs.length >= 1)
  assert.equal(report.counts.bookmarks, 2)
  assert.equal(await fresh.api.document.revision(), 0)
  assert.deepEqual((await fresh.api.document.toDocument()).bookmarks, {})
})

test('markSynced moves the merge base and leaves the revision alone', async () => {
  const { api } = await populated()
  const before = await api.document.revision()
  const local = await api.document.toDocument()

  const synced = await api.document.markSynced()
  assert.equal(synced.base, before)
  assert.equal(await api.document.revision(), before)

  // A change only the other copy carries is now an edit on top of a known
  // base, so it merges without asking.
  const remote = structuredClone(local)
  const live = Object.values(remote.bookmarks).find((bookmark) => !bookmark.deleted_at)
  live.title = 'Renamed on the other browser'
  remote.revision += 1

  const plan = await api.merge.plan(remote)
  assert.equal(plan.conflicts.length, 0)
  assert.ok(Object.values(plan.document.bookmarks).some((b) => b.title === 'Renamed on the other browser'))
})
