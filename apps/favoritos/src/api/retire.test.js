// Removing a tag or a type: which links keep their other tags, which links go
// with it, and how many the dialog is about to touch.

import test from 'node:test'
import assert from 'node:assert/strict'
import { createTestApi } from './fixtures/api.js'
import { isFavoritosError } from '../shared/errors.js'

async function seeded() {
  const { api } = createTestApi()
  await api.types.create({ key: 'it', name: 'IT', sort_order: 10 })
  await api.types.create({ key: 'work', name: 'Work', sort_order: 20 })
  const llm = await api.tags.create({ type_key: 'it', label: 'llm' })
  const css = await api.tags.create({ type_key: 'it', label: 'css' })
  const jira = await api.tags.create({ type_key: 'work', label: 'jira' })

  const a = await api.bookmarks.save({ url: 'https://example.com/a', title: 'A', tag_keys: ['it:llm', 'it:css'] })
  const b = await api.bookmarks.save({ url: 'https://example.com/b', title: 'B', tag_keys: ['it:llm'] })
  const c = await api.bookmarks.save({ url: 'https://example.com/c', title: 'C', tag_keys: ['work:jira'] })

  return {
    api,
    llm: llm.tag,
    css: css.tag,
    jira: jira.tag,
    a: a.bookmark.id,
    b: b.bookmark.id,
    c: c.bookmark.id,
  }
}

async function tagsOf(api, id) {
  return (await api.bookmarks.get(id)).tag_keys
}

async function isLive(api, id) {
  return !(await api.bookmarks.get(id)).deleted_at
}

test('usage counts distinct links, and a link with two tags of a type once', async () => {
  const { api } = await seeded()

  assert.deepEqual(await api.retire.usage({ kind: 'tag', ref: (await api.tags.getByKey('it:llm')).id }), {
    tags: 1,
    links: 2,
  })
  assert.deepEqual(await api.retire.usage({ kind: 'type', ref: 'it' }), { tags: 2, links: 2 })
  assert.deepEqual(await api.retire.usage({ kind: 'type', ref: 'work' }), { tags: 1, links: 1 })
})

test('detaching a tag leaves the links and their other tags alone', async () => {
  const { api, llm, a, b, c } = await seeded()

  const result = await api.retire.removeTag(llm.id, { links: 'detach' })

  assert.equal(result.links, 2)
  assert.deepEqual(await tagsOf(api, a), ['it:css'])
  assert.deepEqual(await tagsOf(api, b), [])
  assert.deepEqual(await tagsOf(api, c), ['work:jira'])
  assert.equal((await api.tags.get(llm.id)).deleted_at == null, false)
  assert.equal(await isLive(api, a), true)
  assert.equal(await isLive(api, b), true)
})

test('deleting the links takes only the ones that carry the tag', async () => {
  const { api, llm, a, b, c } = await seeded()

  const result = await api.retire.removeTag(llm.id, { links: 'delete' })

  assert.equal(result.links, 2)
  assert.equal(await isLive(api, a), false)
  assert.equal(await isLive(api, b), false)
  assert.equal(await isLive(api, c), true)
})

test('a removed tag is hidden from the list and from live tags', async () => {
  const { api, css } = await seeded()
  await api.retire.removeTag(css.id, { links: 'detach' })

  assert.equal((await api.tags.list()).some((tag) => tag.id === css.id), false)
  assert.equal(
    (await api.tags.list({ includeArchived: true, includeDeleted: true })).some(
      (tag) => tag.id === css.id,
    ),
    true,
  )
})

test('a redirect into a removed tag is cleared instead of dangling', async () => {
  const { api, llm, css } = await seeded()
  await api.migration.merge(css.id, llm.id, { source: 'archive' })
  assert.equal((await api.tags.get(css.id)).merged_into, 'it:llm')

  await api.retire.removeTag(llm.id, { links: 'detach' })
  assert.equal((await api.tags.get(css.id)).merged_into, null)
})

test('deleting a type detaches every one of its tags and the type itself', async () => {
  const { api, a, b, c } = await seeded()

  const result = await api.retire.removeType('it', { links: 'detach' })

  assert.deepEqual([result.tags, result.links], [2, 2])
  assert.deepEqual(await tagsOf(api, a), [])
  assert.deepEqual(await tagsOf(api, b), [])
  assert.deepEqual(await tagsOf(api, c), ['work:jira'])
  assert.equal(await isLive(api, a), true)
  assert.equal((await api.types.list()).some((type) => type.key === 'it'), false)
  assert.equal((await api.tags.list()).some((tag) => tag.type_key === 'it'), false)
})

test('deleting a type with its links takes those links and leaves the rest', async () => {
  const { api, a, b, c } = await seeded()

  const result = await api.retire.removeType('it', { links: 'delete' })

  assert.equal(result.links, 2)
  assert.equal(await isLive(api, a), false)
  assert.equal(await isLive(api, b), false)
  assert.equal(await isLive(api, c), true)
  assert.equal((await api.types.list()).some((type) => type.key === 'it'), false)
})

test('a type with no tags still goes', async () => {
  const { api } = await seeded()
  await api.types.create({ key: 'empty', name: 'Empty', sort_order: 30 })

  const result = await api.retire.removeType('empty')
  assert.equal(result.tags, 0)
  assert.equal((await api.types.list()).some((type) => type.key === 'empty'), false)
})

test('an unknown link policy is refused rather than guessed', async () => {
  const { api, llm } = await seeded()

  await assert.rejects(
    () => api.retire.removeTag(llm.id, { links: 'explode' }),
    (error) => isFavoritosError(error) && error.code === 'INVALID_INPUT',
  )
})

test('removing something already removed is refused by name', async () => {
  const { api, llm } = await seeded()
  await api.retire.removeTag(llm.id, { links: 'detach' })

  await assert.rejects(
    () => api.retire.removeTag(llm.id, { links: 'detach' }),
    (error) => isFavoritosError(error) && error.code === 'TAG_NOT_FOUND',
  )
})
