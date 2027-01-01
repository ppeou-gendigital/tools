// The migration primitive on its own: what happens to the source tag, deduping
// when a link already has the target, and the guards around a bad plan.

import test from 'node:test'
import assert from 'node:assert/strict'
import { createTestApi } from './fixtures/api.js'
import { CODES } from '../shared/errors.js'

async function setup() {
  const env = createTestApi()
  await env.api.types.create({ key: 'it', name: 'IT', icon: 'server', color_token: 'cyan', sort_order: 10 })
  await env.api.types.create({ key: 'technology', name: 'Technology', icon: 'cpu', color_token: 'green', sort_order: 20 })
  const ai = await env.api.tags.create({ type_key: 'technology', label: 'ai' })
  const llm = await env.api.tags.create({ type_key: 'it', label: 'llm' })
  return { ...env, ai: ai.tag, llm: llm.tag }
}

test('the source tag survives with a redirect when the disposition is archive', async () => {
  const { api, ai, llm } = await setup()
  const paper = await api.bookmarks.save({ url: 'https://ai.example/paper', tag_keys: ['technology:ai'] })

  const result = await api.migration.merge(ai.id, llm.id, { source: 'archive' })

  assert.equal(result.counts.bookmarks, 1)
  assert.deepEqual((await api.bookmarks.get(paper.bookmark.id)).tag_keys, ['it:llm'])
  const source = await api.tags.get(ai.id)
  assert.equal(source.is_archived, true)
  assert.equal(source.merged_into, 'it:llm')
  assert.equal(source.deleted_at, null)
})

test('keep leaves the source live, delete tombstones it', async () => {
  const { api, ai, llm } = await setup()
  await api.bookmarks.save({ url: 'https://ai.example/paper', tag_keys: ['technology:ai'] })

  await api.migration.merge(ai.id, llm.id, { source: 'keep' })
  let source = await api.tags.get(ai.id)
  assert.equal(source.is_archived, false)
  assert.equal(source.merged_into, null)
  assert.equal(source.deleted_at, null)

  const second = await setup()
  await second.api.bookmarks.save({ url: 'https://ai.example/paper', tag_keys: ['technology:ai'] })
  await second.api.migration.merge(second.ai.id, second.llm.id, { source: 'delete' })

  source = await second.api.tags.get(second.ai.id)
  assert.notEqual(source.deleted_at, null)

  const doc = await second.api.document.toDocument()
  for (const bookmark of Object.values(doc.bookmarks)) {
    assert.equal(bookmark.tag_keys.includes('technology:ai'), false)
  }
})

test('links that already have the target are deduped, not duplicated', async () => {
  const { api, ai, llm } = await setup()
  const both = await api.bookmarks.save({
    url: 'https://ai.example/both',
    tag_keys: ['technology:ai', 'it:llm'],
  })
  const onlySource = await api.bookmarks.save({ url: 'https://ai.example/one', tag_keys: ['technology:ai'] })

  const plan = await api.migration.plan({ from: ai.id, to: llm.id, source: 'archive' })
  assert.equal(plan.counts.bookmarks, 2)
  assert.equal(plan.counts.added, 1)

  await api.migration.apply(plan)
  assert.deepEqual((await api.bookmarks.get(both.bookmark.id)).tag_keys, ['it:llm'])
  assert.deepEqual((await api.bookmarks.get(onlySource.bookmark.id)).tag_keys, ['it:llm'])
})

test('a merge with nothing to move and keep changed nothing', async () => {
  const { api, ai, llm } = await setup()
  const revision = await api.document.revision()

  const result = await api.migration.merge(ai.id, llm.id, { source: 'keep' })
  assert.equal(result.counts.bookmarks, 0)
  assert.equal(await api.document.revision(), revision)
})

test('merging a tag into itself, or with an unknown disposition, is refused', async () => {
  const { api, ai, llm } = await setup()

  await assert.rejects(
    () => api.migration.plan({ from: ai.id, to: ai.id }),
    (error) => error.code === CODES.MIGRATION_INVALID,
  )
  await assert.rejects(
    () => api.migration.plan({ from: ai.id, to: llm.id, source: 'burn' }),
    (error) => error.code === CODES.MIGRATION_INVALID,
  )
  await assert.rejects(
    () => api.migration.plan({ from: 'technology:nope', to: llm.id }),
    (error) => error.code === CODES.TAG_NOT_FOUND,
  )
})

test('migrating an already merged tag plans against its target', async () => {
  const { api, ai, llm } = await setup()
  const third = await api.tags.create({ type_key: 'it', label: 'ai' })
  await api.bookmarks.save({ url: 'https://ai.example/paper', tag_keys: ['technology:ai'] })

  await api.migration.merge(ai.id, llm.id, { source: 'archive' })
  const plan = await api.migration.plan({ from: ai.id, to: third.tag.id })

  assert.equal(plan.from.id, llm.id)
  assert.equal(plan.from.key, 'it:llm')
  assert.equal(plan.counts.bookmarks, 1)
})

test('undo works once, then reports there is nothing to undo', async () => {
  const { api, ai, llm } = await setup()
  const paper = await api.bookmarks.save({ url: 'https://ai.example/paper', tag_keys: ['technology:ai'] })

  await api.migration.merge(ai.id, llm.id, { source: 'archive' })
  await api.migration.undo()

  assert.deepEqual((await api.bookmarks.get(paper.bookmark.id)).tag_keys, ['technology:ai'])
  assert.equal((await api.tags.get(ai.id)).merged_into, null)
  assert.equal(await api.migration.migratedLast(), null)

  await assert.rejects(
    () => api.migration.undo(),
    (error) => error.code === CODES.MIGRATION_INVALID,
  )
})
