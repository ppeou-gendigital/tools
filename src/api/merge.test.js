// The 3-way merge: base, local and remote. Each test builds a real second device
// by importing the base document, then diverges the two the way two browsers do.

import test from 'node:test'
import assert from 'node:assert/strict'
import { createTestApi } from './fixtures/api.js'
import { conflictKey } from './merge.js'
import { CODES } from '../shared/errors.js'

async function seeded() {
  const { api, clock } = createTestApi()
  await api.types.create({ key: 'it', name: 'IT', icon: 'server', color_token: 'cyan', sort_order: 10 })
  await api.types.create({ key: 'project', name: 'Project', icon: 'folders', color_token: 'orange', sort_order: 20 })
  await api.tags.create({ type_key: 'it', label: 'llm' })
  await api.tags.create({ type_key: 'project', label: 'favoritos' })
  const guide = await api.bookmarks.save({
    url: 'https://llm.example/guide',
    title: 'Guide',
    description: 'Base description',
    tag_keys: ['it:llm'],
  })
  return { api, clock, guide: guide.bookmark }
}

// One successful merge, which is what establishes the base for the next one.
async function synced() {
  const env = await seeded()
  const remoteDoc = await env.api.document.toDocument()
  await env.api.merge.apply(await env.api.merge.plan(remoteDoc))
  return env
}

// A second device gets its own id space, so ids never collide by accident the
// way a shared counter would make them.
async function deviceFrom(doc) {
  const env = createTestApi({ idStart: 1000 })
  await env.api.document.importDocument(doc)
  return env
}

test('a first merge unions both sides without a base', async () => {
  const env = await seeded()
  const remote = await deviceFrom(await env.api.document.toDocument())
  await remote.api.bookmarks.save({ url: 'https://remote.example/new', title: 'Remote only' })

  const plan = await env.api.merge.plan(await remote.api.document.toDocument())
  assert.equal(plan.conflicts.length, 0)
  assert.equal(plan.baseRevision, 0)
  assert.equal(plan.counts.bookmarks, 2)

  await env.api.merge.apply(plan)
  assert.equal(await env.api.bookmarks.count(), 2)
  assert.notEqual(await env.api.tags.getByKey('it:llm'), null)
  await env.api.document.assertValid()
})

test('edits to different fields on different devices both survive', async () => {
  const env = await synced()
  const remote = await deviceFrom(await env.api.document.toDocument())

  await env.api.bookmarks.update(env.guide.id, { title: 'Local title' })
  await remote.api.bookmarks.update(env.guide.id, { description: 'Remote description' })

  const plan = await env.api.merge.plan(await remote.api.document.toDocument())
  assert.equal(plan.conflicts.length, 0)
  assert.equal(plan.document.bookmarks[env.guide.id].title, 'Local title')
  assert.equal(plan.document.bookmarks[env.guide.id].description, 'Remote description')

  await env.api.merge.apply(plan)
  const merged = await env.api.bookmarks.get(env.guide.id)
  assert.equal(merged.title, 'Local title')
  assert.equal(merged.description, 'Remote description')
})

test('the same field changed differently is a conflict, and local wins by default', async () => {
  const env = await synced()
  const remote = await deviceFrom(await env.api.document.toDocument())

  await env.api.bookmarks.update(env.guide.id, { title: 'Local title' })
  await remote.api.bookmarks.update(env.guide.id, { title: 'Remote title' })

  const plan = await env.api.merge.plan(await remote.api.document.toDocument())
  assert.equal(plan.conflicts.length, 1)
  const conflict = plan.conflicts[0]
  assert.equal(conflict.kind, 'bookmark')
  assert.equal(conflict.id, env.guide.id)
  assert.equal(conflict.field, 'title')
  assert.deepEqual(conflict.fields, { base: 'Guide', local: 'Local title', remote: 'Remote title' })

  const result = await env.api.merge.apply(plan)
  assert.equal(result.unresolved, 1)
  assert.equal((await env.api.bookmarks.get(env.guide.id)).title, 'Local title')
})

test('a conflict resolves to the chosen side', async () => {
  const env = await synced()
  const remote = await deviceFrom(await env.api.document.toDocument())

  await env.api.bookmarks.update(env.guide.id, { title: 'Local title' })
  await remote.api.bookmarks.update(env.guide.id, { title: 'Remote title' })

  const plan = await env.api.merge.plan(await remote.api.document.toDocument())
  const result = await env.api.merge.apply(plan, {
    [conflictKey(plan.conflicts[0])]: 'remote',
  })

  assert.equal(result.unresolved, 0)
  assert.equal((await env.api.bookmarks.get(env.guide.id)).title, 'Remote title')
})

test('delete beats untouched, but loses to an edit unless the reviewer says so', async () => {
  const untouched = await synced()
  const peer = await deviceFrom(await untouched.api.document.toDocument())
  await untouched.api.bookmarks.delete(untouched.guide.id)

  const quiet = await untouched.api.merge.plan(await peer.api.document.toDocument())
  assert.equal(quiet.conflicts.length, 0)
  assert.notEqual(quiet.document.bookmarks[untouched.guide.id].deleted_at, null)

  const edited = await synced()
  const editor = await deviceFrom(await edited.api.document.toDocument())
  await edited.api.bookmarks.delete(edited.guide.id)
  editor.clock.tick(1000)
  await editor.api.bookmarks.update(edited.guide.id, { title: 'Still useful' })

  const loud = await edited.api.merge.plan(await editor.api.document.toDocument())
  assert.equal(loud.conflicts.length, 1)
  assert.equal(loud.conflicts[0].field, 'deleted_at')

  await edited.api.merge.apply(loud, { [conflictKey(loud.conflicts[0])]: 'remote' })
  const restored = await edited.api.bookmarks.get(edited.guide.id)
  assert.equal(restored.deleted_at, null)
  assert.equal(restored.title, 'Still useful')
})

test('the same tag added on both devices is one tag', async () => {
  const env = await synced()
  const remote = await deviceFrom(await env.api.document.toDocument())

  const mine = await env.api.tags.create({ type_key: 'project', label: 'shared' })
  const theirs = await remote.api.tags.create({ type_key: 'project', label: 'shared' })
  assert.notEqual(mine.tag.id, theirs.tag.id)

  const plan = await env.api.merge.plan(await remote.api.document.toDocument())
  const matches = Object.values(plan.document.tags).filter((tag) => tag.label === 'shared')
  assert.equal(matches.length, 1)

  await env.api.merge.apply(plan)
  assert.equal((await env.api.tags.getByKey('project:shared')).id, mine.tag.id)
})

test('tag sets merge key by key: a local add and a remote remove both apply', async () => {
  const env = await synced()
  await env.api.tags.create({ type_key: 'project', label: 'x' })
  await env.api.tags.create({ type_key: 'project', label: 'y' })
  const base = await env.api.document.toDocument()
  await env.api.merge.apply(await env.api.merge.plan(base))

  const remote = await deviceFrom(base)
  await env.api.bookmarks.update(env.guide.id, { tag_keys: ['it:llm', 'project:x'] })
  await remote.api.bookmarks.update(env.guide.id, { tag_keys: ['project:y'] })

  const plan = await env.api.merge.plan(await remote.api.document.toDocument())
  assert.equal(plan.conflicts.length, 0)
  assert.deepEqual(plan.document.bookmarks[env.guide.id].tag_keys, ['project:x', 'project:y'])

  await env.api.merge.apply(plan)
  assert.deepEqual((await env.api.bookmarks.get(env.guide.id)).tag_keys, ['project:x', 'project:y'])
})

test('a tag renamed on the other device follows a local-only link', async () => {
  const env = await synced()
  const remote = await deviceFrom(await env.api.document.toDocument())
  const llm = await env.api.tags.getByKey('it:llm')

  const local = await env.api.bookmarks.save({ url: 'https://local.example/only', tag_keys: ['it:llm'] })
  await remote.api.tags.rename(llm.id, 'large-language-model')

  const plan = await env.api.merge.plan(await remote.api.document.toDocument())
  const tag = Object.values(plan.document.tags).find((row) => row.id === llm.id)
  assert.equal(tag.label, 'large-language-model')
  assert.deepEqual(plan.document.bookmarks[local.bookmark.id].tag_keys, ['it:large-language-model'])
  assert.deepEqual(plan.repairs, [])

  await env.api.merge.apply(plan)
  assert.deepEqual((await env.api.bookmarks.get(local.bookmark.id)).tag_keys, ['it:large-language-model'])
  await env.api.document.assertValid()
})

test('a plan made before another write is refused', async () => {
  const env = await synced()
  const remote = await deviceFrom(await env.api.document.toDocument())
  await remote.api.bookmarks.save({ url: 'https://remote.example/new' })

  const plan = await env.api.merge.plan(await remote.api.document.toDocument())
  await env.api.bookmarks.save({ url: 'https://local.example/later' })

  await assert.rejects(
    () => env.api.merge.apply(plan),
    (error) => error.code === CODES.MERGE_STALE,
  )
})

test('applying the same remote twice changes nothing the second time', async () => {
  const env = await synced()
  const remote = await deviceFrom(await env.api.document.toDocument())
  await remote.api.bookmarks.save({ url: 'https://remote.example/new', title: 'Remote' })
  const remoteDoc = await remote.api.document.toDocument()

  await env.api.merge.apply(await env.api.merge.plan(remoteDoc))
  const after = await env.api.document.toDocument()
  const again = await env.api.merge.plan(remoteDoc)

  assert.equal(again.conflicts.length, 0)
  assert.deepEqual(again.document.bookmarks, after.bookmarks)
  assert.deepEqual(again.document.tags, after.tags)
  assert.deepEqual(again.document.types, after.types)
  assert.deepEqual(again.repairs, [])
})

test('stats merge additively and never conflict', async () => {
  const env = await synced()
  const remote = await deviceFrom(await env.api.document.toDocument())

  await env.api.bookmarks.open(env.guide.id)
  await env.api.bookmarks.open(env.guide.id)
  await remote.api.bookmarks.open(env.guide.id)

  const plan = await env.api.merge.plan(await remote.api.document.toDocument())
  assert.equal(plan.conflicts.length, 0)
  assert.equal(plan.document.bookmarks[env.guide.id].open_count, 3)

  await env.api.merge.apply(plan)
  assert.equal((await env.api.bookmarks.get(env.guide.id)).open_count, 3)
})

test('an invalid remote document is refused before any merge', async () => {
  const env = await synced()
  const remoteDoc = await env.api.document.toDocument()
  remoteDoc.schema_version = '0.9.0'

  await assert.rejects(
    () => env.api.merge.plan(remoteDoc),
    (error) => error.code === CODES.SCHEMA_UNSUPPORTED,
  )
})

test('a tag deleted remotely drops its key from a link added locally', async () => {
  const env = await synced()
  const shared = await env.api.tags.create({ type_key: 'project', label: 'shared' })
  await env.api.bookmarks.update(env.guide.id, { tag_keys: ['it:llm', 'project:shared'] })
  await env.api.merge.apply(await env.api.merge.plan(await env.api.document.toDocument()))

  const remote = await deviceFrom(await env.api.document.toDocument())
  await remote.api.bookmarks.update(env.guide.id, { tag_keys: ['it:llm'] })
  await remote.api.tags.delete(shared.tag.id)

  const local = await env.api.bookmarks.save({
    url: 'https://local.example/tagged',
    tag_keys: ['project:shared'],
  })

  const plan = await env.api.merge.plan(await remote.api.document.toDocument())
  assert.equal(plan.ok, true)
  assert.deepEqual(plan.document.bookmarks[local.bookmark.id].tag_keys, [])
  assert.ok(
    plan.repairs.some(
      (repair) =>
        repair.kind === 'bookmark' &&
        repair.id === local.bookmark.id &&
        repair.key === 'project:shared' &&
        repair.action === 'drop',
    ),
  )

  // The preview already reflects the drop, so apply has nothing left to repair.
  const result = await env.api.merge.apply(plan)
  assert.deepEqual(result.repairs, [])
  assert.deepEqual((await env.api.bookmarks.get(local.bookmark.id)).tag_keys, [])
  assert.equal((await env.api.tags.getByKey('project:shared')), null)
  await env.api.document.assertValid()
})

test('importing over local data invalidates a plan made before the import', async () => {
  const env = await synced()
  const remote = await deviceFrom(await env.api.document.toDocument())
  await remote.api.bookmarks.save({ url: 'https://remote.example/new' })

  const plan = await env.api.merge.plan(await remote.api.document.toDocument())

  // A file with a lower revision still replaces the content. The import must
  // move the revision forward so the plan cannot apply to the new state.
  const replacement = await env.api.document.toDocument()
  replacement.revision = 0
  replacement.bookmarks[env.guide.id].title = 'Replaced by import'
  await env.api.document.importDocument(replacement)

  assert.equal(await env.api.document.revision(), plan.localRevision + 1)
  await assert.rejects(
    () => env.api.merge.apply(plan),
    (error) => error.code === CODES.MERGE_STALE,
  )
})
