// Two devices, one base. This scenario diverges them the way two browsers do,
// previews the merge, resolves the one conflict, and compares the whole state
// against a golden after each step. The preview must leave the first device
// untouched, and a peer that never saw the merge must not be able to undo it.

import test from 'node:test'
import assert from 'node:assert/strict'
import { createTestApi } from '../fixtures/api.js'
import { capture, createChecker } from '../fixtures/state.js'
import { conflictKey } from '../merge.js'

async function seed() {
  const env = createTestApi()
  const { api, clock } = env
  await api.types.create({ key: 'it', name: 'IT', icon: 'server', color_token: 'cyan', sort_order: 10 })
  await api.types.create({ key: 'project', name: 'Project', icon: 'folders', color_token: 'orange', sort_order: 20 })
  await api.types.create({ key: 'technology', name: 'Technology', icon: 'cpu', color_token: 'green', sort_order: 30 })
  await api.tags.create({ type_key: 'it', label: 'llm' })
  await api.tags.create({ type_key: 'project', label: 'favoritos' })
  await api.tags.create({ type_key: 'technology', label: 'frontend' })
  clock.tick(500)

  const guide = await api.bookmarks.save({
    url: 'https://llm.example/guide',
    title: 'Guide',
    description: 'Base description',
    tag_keys: ['it:llm', 'project:favoritos'],
  })
  clock.tick(500)
  const paper = await api.bookmarks.save({
    url: 'https://ai.example/paper',
    title: 'Paper',
    tag_keys: ['technology:frontend'],
  })
  clock.tick(500)
  const parks = await api.bookmarks.save({
    url: 'https://parks.example/austin',
    title: 'Austin parks',
    tag_keys: ['project:favoritos'],
  })
  clock.tick(500)
  return { ...env, guideId: guide.bookmark.id, parksId: parks.bookmark.id, paperId: paper.bookmark.id }
}

test('merge scenario lands on the exact state both devices agree with', async () => {
  const local = await seed()
  const state = createChecker({ scenario: 'merge' })

  await state.checkpoint('00-before-first-sync', await capture(local.api))

  // 01: the first sync uploads local and stores what was sent as the merge base.
  const uploaded = await local.api.document.toDocument()
  const first = await local.api.merge.plan(uploaded)
  assert.equal(first.conflicts.length, 0)
  await local.api.merge.apply(first)
  await state.checkpoint('01-base', await capture(local.api))

  // A second device starts from exactly that base.
  const base = await local.api.document.toDocument()
  const remote = createTestApi({ idStart: 1000 })
  await remote.api.document.importDocument(base)

  // Local diverges: an edit, a new link carrying the tag that is about to be
  // renamed, and a delete.
  local.clock.tick(1000)
  await local.api.bookmarks.update(local.guideId, { title: 'Local guide' })
  local.clock.tick(1000)
  const fresh = await local.api.bookmarks.save({
    url: 'https://local.example/only',
    title: 'Local only',
    tag_keys: ['technology:frontend'],
  })
  local.clock.tick(1000)
  await local.api.bookmarks.delete(local.parksId)
  local.clock.tick(1000)

  // Remote diverges: another field on the same link, a conflicting title, a tag
  // rename, and a new tag applied to the shared link.
  remote.clock.tick(2000)
  await remote.api.bookmarks.update(local.guideId, { description: 'Remote description' })
  remote.clock.tick(1000)
  await remote.api.bookmarks.update(local.guideId, { title: 'Remote guide' })
  remote.clock.tick(1000)
  const frontend = await remote.api.tags.getByKey('technology:frontend')
  await remote.api.tags.rename(frontend.id, 'css')
  remote.clock.tick(1000)
  await remote.api.tags.create({ type_key: 'project', label: 'porto' })
  remote.clock.tick(1000)
  await remote.api.bookmarks.update(local.guideId, {
    tag_keys: ['it:llm', 'project:favoritos', 'project:porto'],
  })

  await state.checkpoint('02-diverged', await capture(local.api))

  // 03: the preview changes nothing. Local tag keys are remapped so the local-only
  // link already shows the remote rename, without the key being dropped.
  const plan = await local.api.merge.plan(await remote.api.document.toDocument())
  assert.equal(plan.conflicts.length, 1)
  assert.equal(plan.conflicts[0].field, 'title')
  assert.deepEqual(plan.document.bookmarks[fresh.bookmark.id].tag_keys, ['technology:css'])
  assert.equal(plan.document.bookmarks[local.parksId].deleted_at !== null, true)
  assert.deepEqual(plan.document.bookmarks[local.guideId].tag_keys, [
    'it:llm',
    'project:favoritos',
    'project:porto',
  ])
  await state.checkpoint('03-planned', await capture(local.api))

  // 04: applied, with the title conflict resolved to the remote value. Every
  // other decision was made without asking.
  const applied = await local.api.merge.apply(plan, {
    [conflictKey(plan.conflicts[0])]: 'remote',
  })
  assert.equal(applied.unresolved, 0)
  const guide = await local.api.bookmarks.get(local.guideId)
  assert.equal(guide.title, 'Remote guide')
  assert.equal(guide.description, 'Remote description')
  assert.deepEqual((await local.api.bookmarks.get(fresh.bookmark.id)).tag_keys, ['technology:css'])
  assert.equal(await local.api.bookmarks.count(), 3)
  await local.api.document.assertValid()
  await state.checkpoint('04-merged', await capture(local.api))

  // A peer still holding the pre-merge remote copy cannot roll anything back:
  // its copy is older than the base, so the merge keeps the merged state and only
  // bumps the revision.
  const before = await capture(local.api)
  const stale = await local.api.merge.plan(await remote.api.document.toDocument())
  assert.deepEqual(stale.repairs, [])
  const again = await local.api.merge.apply(stale)
  const after = await capture(local.api)

  assert.deepEqual(after.document, before.document)
  assert.equal(again.revision, before.revision)
  assert.equal(after.revision, before.revision)
})
