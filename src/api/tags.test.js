// Tag and type rules: identity, rewrites, archives and the guards that stop a
// delete from stranding a key.

import test from 'node:test'
import assert from 'node:assert/strict'
import { createTestApi } from './fixtures/api.js'
import { CODES } from '../shared/errors.js'

async function setup() {
  const env = createTestApi()
  await env.api.types.create({ key: 'it', name: 'IT', icon: 'server', color_token: 'cyan', sort_order: 10 })
  await env.api.types.create({ key: 'technology', name: 'Technology', icon: 'cpu', color_token: 'green', sort_order: 20 })
  return env
}

test('creating an existing tag returns it and writes nothing', async () => {
  const { api, clock } = await setup()
  const first = await api.tags.create({ type_key: 'technology', label: 'ai' })
  clock.tick()
  const revision = await api.document.revision()

  const again = await api.tags.create({ type_key: 'technology', label: 'AI' })
  assert.equal(again.created, false)
  assert.equal(again.tag.id, first.tag.id)
  assert.equal(again.tag.label, 'ai')
  assert.equal(await api.document.revision(), revision)
})

test('a new tag lands at the end of its type, and order is per type', async () => {
  const { api } = await setup()
  const ai = await api.tags.create({ type_key: 'technology', label: 'ai' })
  const web = await api.tags.create({ type_key: 'technology', label: 'web' })
  const llm = await api.tags.create({ type_key: 'it', label: 'llm' })

  assert.equal(ai.tag.sort_order, 10)
  assert.equal(web.tag.sort_order, 20)
  // A second type starts its own sequence: Settings orders inside a type.
  assert.equal(llm.tag.sort_order, 10)
  assert.deepEqual(
    (await api.tags.list()).map((tag) => tag.label),
    ['llm', 'ai', 'web'],
  )
})

test('update moves a tag inside its type without rewriting links', async () => {
  const { api } = await setup()
  const alpha = await api.tags.create({ type_key: 'it', label: 'alpha' })
  const beta = await api.tags.create({ type_key: 'it', label: 'beta' })
  const link = await api.bookmarks.save({ url: 'https://ai.example/paper', tag_keys: ['it:alpha'] })

  const moved = await api.tags.update(beta.tag.id, { sort_order: 1 })
  assert.equal(moved.tag.sort_order, 1)
  assert.equal(moved.tag.label, 'beta')
  assert.deepEqual(
    (await api.tags.list()).map((tag) => tag.label),
    ['beta', 'alpha'],
  )
  assert.deepEqual((await api.bookmarks.get(link.bookmark.id)).tag_keys, ['it:alpha'])

  await assert.rejects(
    () => api.tags.update(alpha.tag.id, { label: 'renamed' }),
    (error) => error.code === CODES.INVALID_INPUT,
  )
  await assert.rejects(
    () => api.tags.update(alpha.tag.id, { sort_order: 1.5 }),
    (error) => error.code === CODES.INVALID_INPUT,
  )
})

test('retyping sends the tag to the end of its new type and keeps the old order', async () => {
  const { api } = await setup()
  const alpha = await api.tags.create({ type_key: 'it', label: 'alpha' })
  await api.tags.create({ type_key: 'it', label: 'beta' })
  await api.tags.create({ type_key: 'technology', label: 'ai' })

  const moved = await api.tags.retype(alpha.tag.id, 'technology')
  assert.equal(moved.tag.sort_order, 20)
  await api.tags.rename(alpha.tag.id, 'gamma')
  assert.deepEqual(
    (await api.tags.list({ type_key: 'technology' })).map((tag) => tag.label),
    ['ai', 'gamma'],
  )
  assert.deepEqual(
    (await api.tags.list({ type_key: 'it' })).map((tag) => tag.label),
    ['beta'],
  )
})

test('a tag needs an existing type', async () => {
  const { api } = await setup()
  await assert.rejects(
    () => api.tags.create({ type_key: 'nope', label: 'x' }),
    (error) => error.code === CODES.TYPE_NOT_FOUND,
  )
  await assert.rejects(
    () => api.tags.create({ type_key: 'it', label: '!!' }),
    (error) => error.code === CODES.INVALID_LABEL,
  )
})

test('renaming rewrites the links and any redirect pointing at the old key', async () => {
  const { api } = await setup()
  const ai = await api.tags.create({ type_key: 'technology', label: 'ai' })
  const llm = await api.tags.create({ type_key: 'it', label: 'llm' })
  const paper = await api.bookmarks.save({ url: 'https://ai.example/paper', tag_keys: ['technology:ai'] })

  await api.migration.merge(ai.tag.id, llm.tag.id, { source: 'archive' })
  const renamed = await api.tags.rename(llm.tag.id, 'large-language-model')

  assert.equal(renamed.tag.label, 'large-language-model')
  assert.deepEqual((await api.bookmarks.get(paper.bookmark.id)).tag_keys, ['it:large-language-model'])
  assert.equal((await api.tags.get(ai.tag.id)).merged_into, 'it:large-language-model')
  assert.equal((await api.tags.resolveKey('technology:ai')).id, llm.tag.id)
})

test('a rename cannot land on a live tag', async () => {
  const { api } = await setup()
  await api.tags.create({ type_key: 'it', label: 'llm' })
  const other = await api.tags.create({ type_key: 'it', label: 'other' })

  await assert.rejects(
    () => api.tags.rename(other.tag.id, 'llm'),
    (error) => error.code === CODES.TAG_EXISTS,
  )
})

test('retyping moves the tag and its links to the new namespace', async () => {
  const { api } = await setup()
  const ai = await api.tags.create({ type_key: 'technology', label: 'ai' })
  const paper = await api.bookmarks.save({ url: 'https://ai.example/paper', tag_keys: ['technology:ai'] })

  const moved = await api.tags.retype(ai.tag.id, 'it')
  assert.equal(moved.tag.type_key, 'it')
  assert.deepEqual((await api.bookmarks.get(paper.bookmark.id)).tag_keys, ['it:ai'])
})

test('archiving is reversible and does not touch links', async () => {
  const { api } = await setup()
  const ai = await api.tags.create({ type_key: 'technology', label: 'ai' })
  const paper = await api.bookmarks.save({ url: 'https://ai.example/paper', tag_keys: ['technology:ai'] })

  await api.tags.archive(ai.tag.id)
  assert.deepEqual((await api.tags.list()).map((tag) => tag.id), [])
  assert.equal((await api.tags.list({ includeArchived: true })).length, 1)
  assert.deepEqual((await api.bookmarks.get(paper.bookmark.id)).tag_keys, ['technology:ai'])

  const revision = await api.document.revision()
  await api.tags.archive(ai.tag.id)
  assert.equal(await api.document.revision(), revision)

  await api.tags.unarchive(ai.tag.id)
  assert.equal((await api.tags.get(ai.tag.id)).is_archived, false)
})

test('a tag held by a link cannot be deleted, only merged or archived', async () => {
  const { api } = await setup()
  const ai = await api.tags.create({ type_key: 'technology', label: 'ai' })
  const paper = await api.bookmarks.save({ url: 'https://ai.example/paper', tag_keys: ['technology:ai'] })

  await assert.rejects(
    () => api.tags.delete(ai.tag.id),
    (error) => error.code === CODES.TAG_IN_USE && error.details.bookmarks === 1,
  )

  await api.bookmarks.update(paper.bookmark.id, { tag_keys: [] })
  const deleted = await api.tags.delete(ai.tag.id)
  assert.notEqual(deleted.tag.deleted_at, null)
  // get returns the tombstone; live views filter it out
  assert.equal((await api.tags.list({ includeArchived: true, includeDeleted: true })).length, 1)
  assert.equal(await api.tags.getByKey('technology:ai'), null)
})

test('a type in use cannot be deleted, and its key never changes', async () => {
  const { api } = await setup()
  const ai = await api.tags.create({ type_key: 'technology', label: 'ai' })

  await assert.rejects(
    () => api.types.delete('technology'),
    (error) => error.code === CODES.TYPE_IN_USE && error.details.tags === 1,
  )
  await assert.rejects(
    () => api.types.update('technology', { key: 'tech' }),
    (error) => error.code === CODES.IMMUTABLE_FIELD,
  )

  await api.tags.delete(ai.tag.id)
  const { type } = await api.types.delete('technology')
  assert.notEqual(type.deleted_at, null)
  assert.notEqual(await api.types.get('technology'), null)
  assert.equal((await api.types.list()).some((row) => row.key === 'technology'), false)
})

test('a type update changes presentation only', async () => {
  const { api } = await setup()
  const { type } = await api.types.update('it', { name: 'Information Technology', icon: 'device-desktop', color_token: 'indigo', sort_order: 5 })
  assert.equal(type.name, 'Information Technology')
  assert.equal(type.icon, 'device-desktop')
  assert.equal(type.color_token, 'indigo')
  assert.equal(type.sort_order, 5)
  assert.equal(type.key, 'it')

  await assert.rejects(
    () => api.types.update('it', { colour: 'red' }),
    (error) => error.code === CODES.INVALID_INPUT,
  )
})

test('a rename reaches into the bin, so a restore comes back with a live key', async () => {
  const { api } = await setup()
  const ai = await api.tags.create({ type_key: 'technology', label: 'ai' })
  const paper = await api.bookmarks.save({ url: 'https://ai.example/paper', tag_keys: ['technology:ai'] })
  await api.bookmarks.delete(paper.bookmark.id)

  await api.tags.rename(ai.tag.id, 'machine-learning')
  const { bookmark, dropped } = await api.bookmarks.restore(paper.bookmark.id)

  assert.deepEqual(bookmark.tag_keys, ['technology:machine-learning'])
  assert.deepEqual(dropped, [])
})

test('a restore drops and reports a tag key deleted while the link was in the bin', async () => {
  const { api } = await setup()
  const ai = await api.tags.create({ type_key: 'technology', label: 'ai' })
  const paper = await api.bookmarks.save({ url: 'https://ai.example/paper', tag_keys: ['technology:ai'] })
  await api.bookmarks.delete(paper.bookmark.id)
  await api.tags.delete(ai.tag.id)

  const { bookmark, dropped } = await api.bookmarks.restore(paper.bookmark.id)
  assert.deepEqual(bookmark.tag_keys, [])
  assert.deepEqual(dropped, ['technology:ai'])
  await api.document.assertValid()
})

test('deleting an already deleted tag changes nothing', async () => {
  const { api } = await setup()
  const ai = await api.tags.create({ type_key: 'technology', label: 'ai' })
  await api.tags.delete(ai.tag.id)
  const revision = await api.document.revision()

  const again = await api.tags.delete(ai.tag.id)
  assert.equal(again.tag.deleted_at !== null, true)
  assert.equal(await api.document.revision(), revision)
})

test('a type update that changes nothing does not write, and long fields are clamped', async () => {
  const { api } = await setup()
  const revision = await api.document.revision()

  const same = await api.types.update('it', { name: 'IT' })
  assert.equal(same.type.name, 'IT')
  assert.equal(await api.document.revision(), revision)

  const long = await api.types.update('it', {
    name: 'n'.repeat(80),
    icon: 'i'.repeat(60),
    color_token: 'c'.repeat(40),
  })
  assert.equal(long.type.name.length, 32)
  assert.equal(long.type.icon.length, 48)
  assert.equal(long.type.color_token.length, 24)
  await api.document.assertValid()
})
