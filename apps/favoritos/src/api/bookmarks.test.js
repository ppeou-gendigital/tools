// Bookmark rules: identity by canonical URL, edits, tombstones, statistics and
// the filters the UI will build on.

import test from 'node:test'
import assert from 'node:assert/strict'
import { createTestApi } from './fixtures/api.js'
import { CODES } from '../shared/errors.js'

async function setup() {
  const env = createTestApi()
  await env.api.types.create({ key: 'it', name: 'IT', icon: 'server', color_token: 'cyan', sort_order: 10 })
  await env.api.types.create({ key: 'project', name: 'Project', icon: 'folders', color_token: 'orange', sort_order: 20 })
  await env.api.tags.create({ type_key: 'it', label: 'llm' })
  await env.api.tags.create({ type_key: 'project', label: 'favoritos' })
  return env
}

test('the same page saved twice is one record, whatever the URL spelling', async () => {
  const { api, clock } = await setup()
  const first = await api.bookmarks.save({ url: 'https://Example.com:443/x/?utm_source=a#', title: 'X' })
  clock.tick()
  const second = await api.bookmarks.save({ url: 'https://example.com/x', title: 'X again' })
  clock.tick()
  const third = await api.bookmarks.save({ url: 'HTTPS://EXAMPLE.COM:443/x/', title: 'X' })

  assert.equal(first.created, true)
  assert.equal(second.created, false)
  assert.equal(third.created, false)
  assert.equal(second.bookmark.id, first.bookmark.id)
  assert.equal(third.bookmark.id, first.bookmark.id)
  assert.equal(second.bookmark.title, 'X')
  assert.equal(await api.bookmarks.count(), 1)
  // two type/tag writes plus the first save; the duplicates wrote nothing
  assert.equal(await api.document.revision(), 5)
})

test('a rejected URL saves nothing', async () => {
  const { api } = await setup()
  const revision = await api.document.revision()
  await assert.rejects(
    () => api.bookmarks.save({ url: 'ftp://example.com/x' }),
    (error) => error.code === CODES.INVALID_URL,
  )
  assert.equal(await api.document.revision(), revision)
  assert.equal(await api.bookmarks.count(), 0)
})

test('a link can be saved untagged and tagged later', async () => {
  const { api } = await setup()
  const { bookmark } = await api.bookmarks.save({ url: 'https://example.com/plain' })
  assert.deepEqual(bookmark.tag_keys, [])

  const { bookmark: updated } = await api.bookmarks.update(bookmark.id, { tag_keys: ['it:llm'] })
  assert.deepEqual(updated.tag_keys, ['it:llm'])
})

test('updating to a URL another bookmark already has is refused', async () => {
  const { api } = await setup()
  const a = await api.bookmarks.save({ url: 'https://example.com/a' })
  const b = await api.bookmarks.save({ url: 'https://example.com/b' })

  await assert.rejects(
    () => api.bookmarks.update(b.bookmark.id, { url: 'https://example.com/a' }),
    (error) => error.code === CODES.DUPLICATE_URL && error.details.id === a.bookmark.id,
  )
  assert.equal((await api.bookmarks.get(b.bookmark.id)).url, 'https://example.com/b')
})

test('fields outside the editable set are refused', async () => {
  const { api } = await setup()
  const { bookmark } = await api.bookmarks.save({ url: 'https://example.com/a' })

  await assert.rejects(
    () => api.bookmarks.update(bookmark.id, { open_count: 99 }),
    (error) => error.code === CODES.IMMUTABLE_FIELD,
  )
  await assert.rejects(
    () => api.bookmarks.update(bookmark.id, { id: '01a2833a-de38-7000-8000-0000000000ff' }),
    (error) => error.code === CODES.IMMUTABLE_FIELD,
  )
})

test('an unchanged update does not bump the revision', async () => {
  const { api } = await setup()
  const { bookmark } = await api.bookmarks.save({ url: 'https://example.com/a', title: 'A' })
  const revision = await api.document.revision()

  const result = await api.bookmarks.update(bookmark.id, { title: 'A' })
  assert.equal(result.updated, false)
  assert.equal(await api.document.revision(), revision)
})

test('delete is a tombstone: hidden from the default list, still in the document', async () => {
  const { api } = await setup()
  const { bookmark } = await api.bookmarks.save({ url: 'https://example.com/a' })

  await api.bookmarks.delete(bookmark.id)
  assert.equal(await api.bookmarks.count(), 0)
  assert.equal(await api.bookmarks.count({ deletedOnly: true }), 1)
  assert.equal(await api.bookmarks.count({ includeDeleted: true }), 1)
  assert.deepEqual((await api.bookmarks.list({ deletedOnly: true })).map((row) => row.id), [bookmark.id])

  const doc = await api.document.toDocument()
  assert.notEqual(doc.bookmarks[bookmark.id].deleted_at, null)
})

test('restoring brings a link back, but not over a live duplicate', async () => {
  const { api } = await setup()
  const { bookmark } = await api.bookmarks.save({ url: 'https://example.com/a' })
  await api.bookmarks.delete(bookmark.id)

  const { bookmark: restored } = await api.bookmarks.restore(bookmark.id)
  assert.equal(restored.deleted_at, null)
  assert.equal(await api.bookmarks.count(), 1)

  await api.bookmarks.delete(bookmark.id)
  await assert.rejects(
    () => api.bookmarks.save({ url: 'https://example.com/a' }).then(() => api.bookmarks.restore(bookmark.id)),
    (error) => error.code === CODES.DUPLICATE_URL,
  )
})

test('purge only removes tombstones past the retention window', async () => {
  const { api, clock } = await setup()
  const { bookmark } = await api.bookmarks.save({ url: 'https://example.com/temp' })
  await api.bookmarks.delete(bookmark.id)

  clock.advanceDays(100)
  assert.deepEqual((await api.document.purgeTombstones({ olderThanDays: 180 })).purged, {
    bookmarks: 0,
    tags: 0,
    types: 0,
  })
  assert.notEqual(await api.bookmarks.get(bookmark.id), null)

  clock.advanceDays(100)
  assert.equal((await api.document.purgeTombstones({ olderThanDays: 180 })).purged.bookmarks, 1)
  assert.equal(await api.bookmarks.get(bookmark.id), null)
})

test('opening a link counts and dates the open, never the content edit', async () => {
  const { api, clock } = await setup()
  const { bookmark } = await api.bookmarks.save({ url: 'https://example.com/a' })

  clock.tick(5000)
  await api.bookmarks.open(bookmark.id)
  const after = await api.bookmarks.get(bookmark.id)

  assert.equal(after.open_count, 1)
  assert.equal(after.last_opened_at, clock.iso())
  assert.equal(after.updated_at, bookmark.updated_at)

  await api.bookmarks.delete(bookmark.id)
  await assert.rejects(
    () => api.bookmarks.open(bookmark.id),
    (error) => error.code === CODES.BOOKMARK_NOT_FOUND,
  )
})

test('listing filters by tag, type, domain, untagged, text and sort', async () => {
  const { api } = await setup()
  const a = await api.bookmarks.save({ url: 'https://a.example/one', title: 'Zebra', tag_keys: ['it:llm'] })
  const b = await api.bookmarks.save({ url: 'https://b.example/two', title: 'apple', tag_keys: ['project:favoritos'] })
  const c = await api.bookmarks.save({ url: 'https://a.example/three', title: 'Mango' })
  await api.bookmarks.open(c.bookmark.id)

  assert.deepEqual((await api.bookmarks.list({ tag: 'it:llm' })).map((row) => row.id), [a.bookmark.id])
  assert.deepEqual((await api.bookmarks.list({ type: 'project' })).map((row) => row.id), [b.bookmark.id])
  assert.deepEqual((await api.bookmarks.list({ untagged: true })).map((row) => row.id), [c.bookmark.id])
  assert.deepEqual(
    (await api.bookmarks.list({ domain: 'a.example' })).map((row) => row.id).sort(),
    [a.bookmark.id, c.bookmark.id].sort(),
  )
  assert.deepEqual((await api.bookmarks.list({ text: 'mang' })).map((row) => row.id), [c.bookmark.id])
  assert.deepEqual(
    (await api.bookmarks.list({ sort: 'title' })).map((row) => row.title),
    ['apple', 'Mango', 'Zebra'],
  )
  assert.deepEqual(
    (await api.bookmarks.list({ sort: 'most-opened' })).map((row) => row.id),
    [c.bookmark.id, b.bookmark.id, a.bookmark.id],
  )
})

test('search folds diacritics and understands tag, type, site and is: filters', async () => {
  const { api } = await setup()
  const cafe = await api.bookmarks.save({ url: 'https://cafe.example/menu', title: 'Café Soleil', tag_keys: ['it:llm'] })
  const other = await api.bookmarks.save({ url: 'https://other.example/x', title: 'Other', tag_keys: ['project:favoritos'] })
  await api.bookmarks.save({ url: 'https://third.example/x', title: 'Third' })

  assert.deepEqual((await api.search.search('cafe')).map((row) => row.id), [cafe.bookmark.id])
  assert.deepEqual((await api.search.search('#it:llm')).map((row) => row.id), [cafe.bookmark.id])
  assert.deepEqual((await api.search.search('type:project')).map((row) => row.id), [other.bookmark.id])
  assert.deepEqual((await api.search.search('site:other.example')).map((row) => row.id), [other.bookmark.id])
  assert.deepEqual((await api.search.search('is:untagged')).map((row) => row.id).length, 1)
  assert.deepEqual(await api.search.search('nothing-matches-this'), [])
})

test('concurrent saves are serialised: one revision each, no duplicates', async () => {
  const { api } = await setup()
  const before = await api.document.revision()

  await Promise.all(
    Array.from({ length: 10 }, (_, index) => api.bookmarks.save({ url: `https://example.com/p${index}` })),
  )
  assert.equal(await api.bookmarks.count(), 10)
  assert.equal(await api.document.revision(), before + 10)

  const [first, second] = await Promise.all([
    api.bookmarks.save({ url: 'https://example.com/same' }),
    api.bookmarks.save({ url: 'https://example.com/same/' }),
  ])
  assert.equal(first.bookmark.id, second.bookmark.id)
  assert.equal([first.created, second.created].filter(Boolean).length, 1)
  assert.equal(await api.bookmarks.count({ text: 'example.com/same' }), 1)
})

test('is:duplicate surfaces links an import left twice', async () => {
  const { api } = await setup()
  const { bookmark } = await api.bookmarks.save({ url: 'https://example.com/dup' })

  const doc = await api.document.toDocument()
  const twin = structuredClone(doc.bookmarks[bookmark.id])
  twin.id = '01a2833a-de38-7000-8000-0000000000d1'
  doc.bookmarks[twin.id] = twin
  await api.document.importDocument(doc)

  const found = await api.search.search('is:duplicate')
  assert.deepEqual(found.map((row) => row.id).sort(), [bookmark.id, twin.id].sort())
})
