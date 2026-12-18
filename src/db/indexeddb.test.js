// The IndexedDB adapter: the shared contract under fake-indexeddb, then the whole
// API on top of it, including a close/reopen to prove records really reached disk.

import test from 'node:test'
import assert from 'node:assert/strict'
import { indexedDB } from 'fake-indexeddb'
import { createIndexedDbStore, deleteIndexedDb } from './indexeddb.js'
import { runContract } from './contract.js'
import { createTestApi } from '../api/fixtures/api.js'

let counter = 0
const uniqueName = () => `favoritos-contract-${process.pid}-${++counter}`

runContract(() => createIndexedDbStore({ name: uniqueName(), factory: indexedDB }), {
  label: 'indexeddb',
})

test('indexeddb: the API builds and reads the same document as the memory store', async () => {
  const name = uniqueName()
  const store = createIndexedDbStore({ name, factory: indexedDB })
  const { api, clock } = createTestApi({ store })

  await api.types.create({ key: 'it', name: 'IT', icon: 'server', color_token: 'cyan', sort_order: 10 })
  const ai = await api.tags.create({ type_key: 'it', label: 'ai' })
  clock.tick(1000)
  const guide = await api.bookmarks.save({
    url: 'https://llm.example/guide',
    title: 'Guide',
    tag_keys: ['it:ai'],
  })
  clock.tick(1000)
  await api.bookmarks.open(guide.bookmark.id)
  clock.tick(1000)
  await api.tags.rename(ai.tag.id, 'llm')
  clock.tick(1000)

  const doc = await api.document.toDocument()
  assert.equal(doc.revision, 5)
  assert.deepEqual((await api.bookmarks.get(guide.bookmark.id)).tag_keys, ['it:llm'])
  assert.equal((await api.search.search('#it:llm')).length, 1)

  // Close and reopen the connection: everything above came from disk.
  await store.close()
  const reopened = createIndexedDbStore({ name, factory: indexedDB })
  const again = createTestApi({ store: reopened })
  assert.deepEqual(await again.api.document.toDocument(), doc)
  assert.equal(await again.api.document.revision(), doc.revision)
  await reopened.close()
  await deleteIndexedDb(name, indexedDB)
})

test('indexeddb: a failed transaction leaves the previous state on disk', async () => {
  const name = uniqueName()
  const store = createIndexedDbStore({ name, factory: indexedDB })
  const { api } = createTestApi({ store })
  await api.types.create({ key: 'it', name: 'IT', icon: 'server', color_token: 'cyan', sort_order: 10 })
  await api.tags.create({ type_key: 'it', label: 'ai' })
  const before = await api.document.toDocument()

  await assert.rejects(
    () =>
      store.transaction(async (tx) => {
        await tx.put('bookmarks', {
          id: '01a2833a-de38-7000-8000-0000000000ff',
          url: 'https://example.com/x',
          url_hash: 'f'.repeat(64),
          title: 'X',
          description: null,
          tag_keys: [],
          created_at: '2026-12-17T09:00:00.000Z',
          updated_at: '2026-12-17T09:00:00.000Z',
          last_opened_at: null,
          open_count: 0,
          deleted_at: null,
        })
        throw new Error('boom')
      }),
    /boom/,
  )

  assert.deepEqual(await api.document.toDocument(), before)
  await store.close()
  await deleteIndexedDb(name, indexedDB)
})
