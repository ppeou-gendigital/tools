// The CRUD scenario: build the database from empty, change it the way a person
// would, and after every step compare the whole state against a committed
// golden. The undo/redo pair proves migration is exactly reversible.

import test from 'node:test'
import assert from 'node:assert/strict'
import { createTestApi } from '../fixtures/api.js'
import { createChecker, capture } from '../fixtures/state.js'
import { LINKS, TAGS, TYPES } from '../fixtures/world.js'

test('CRUD scenario reproduces the exact database state after every step', async () => {
  const { api, clock } = createTestApi()
  const state = createChecker({ scenario: 'crud' })
  const tagId = {}
  const saved = {}

  // 00: an empty document. Nothing has been written, so revision is 0 and the
  // document timestamp does not exist yet.
  await state.checkpoint('00-empty', await capture(api))

  // 01: types, created through the API rather than seeded.
  for (const type of TYPES) {
    const { type: created, created: isNew } = await api.types.create(type)
    assert.equal(isNew, true)
    assert.equal(created.key, type.key)
    clock.tick(500)
  }
  assert.equal((await api.types.list()).length, TYPES.length)
  await state.checkpoint('01-types', await capture(api))

  // 02: tags, one per concept. Creating an existing key returns the tag that is
  // already there and must not bump the revision.
  for (const tag of TAGS) {
    const { tag: created, created: isNew } = await api.tags.create(tag)
    assert.equal(isNew, true)
    tagId[`${tag.type_key}:${tag.label}`] = created.id
    clock.tick(500)
  }

  const beforeRecreate = await capture(api)
  const again = await api.tags.create(TAGS[0])
  assert.equal(again.created, false)
  assert.equal(again.tag.id, tagId['place:austin'])
  state.expectUnchanged(beforeRecreate, await capture(api))

  await state.checkpoint('02-tags', await capture(api))

  // 03: links with zero, one and several tags. The newsletter link is the same
  // page as the guide, so it does not create a second record.
  for (const [name, link] of Object.entries(LINKS)) {
    saved[name] = await api.bookmarks.save(link)
    clock.tick(1000)
  }
  assert.equal(saved.untagged.bookmark.tag_keys.length, 0)
  assert.equal(saved.parks.bookmark.tag_keys.length, 1)
  assert.equal(saved.guide.bookmark.tag_keys.length, 3)
  assert.equal(saved.guideTracking.created, false)
  assert.equal(saved.guideTracking.bookmark.id, saved.guide.bookmark.id)
  assert.equal(saved.guideTracking.bookmark.url, 'https://llm.example/guide')
  assert.equal(await api.bookmarks.count(), 6)
  await state.checkpoint('03-links', await capture(api))

  // 04: edit a link and its tags, open a link twice, rename a tag. Opening is a
  // statistic: it must not touch the content timestamp.
  const untaggedBefore = await api.bookmarks.get(saved.untagged.bookmark.id)

  await api.bookmarks.update(saved.parks.bookmark.id, {
    title: 'Austin parks and trails',
    description: 'Trail map and closures',
    tag_keys: ['place:austin', 'people:mom'],
  })
  clock.tick(1000)

  await api.bookmarks.update(saved.guide.bookmark.id, {
    tag_keys: ['it:llm', 'project:favoritos'],
  })
  clock.tick(1000)

  await api.bookmarks.open(saved.untagged.bookmark.id)
  await api.bookmarks.open(saved.untagged.bookmark.id)
  clock.tick(1000)

  const renamed = await api.tags.rename(tagId['technology:frontend'], 'css')
  assert.equal(renamed.tag.label, 'css')
  assert.equal(renamed.rewritten, 1)
  clock.tick(1000)

  const untaggedAfter = await api.bookmarks.get(saved.untagged.bookmark.id)
  assert.equal(untaggedAfter.open_count, untaggedBefore.open_count + 2)
  assert.equal(untaggedAfter.updated_at, untaggedBefore.updated_at)
  assert.deepEqual((await api.bookmarks.get(saved.css.bookmark.id)).tag_keys, ['technology:css'])
  await state.checkpoint('04-updated', await capture(api))

  // 05: tombstone a link, archive a tag. Both disappear from the default views
  // but stay in the document.
  await api.bookmarks.delete(saved.temp.bookmark.id)
  clock.tick(1000)
  await api.tags.archive(tagId['people:mom'])
  clock.tick(1000)

  assert.equal(await api.bookmarks.count(), 5)
  const live = await api.bookmarks.list()
  assert.ok(!live.some((bookmark) => bookmark.id === saved.temp.bookmark.id))
  assert.ok(!(await api.tags.list()).some((tag) => tag.id === tagId['people:mom']))
  assert.ok((await api.tags.list({ includeArchived: true })).some((tag) => tag.id === tagId['people:mom']))
  await state.checkpoint('05-deleted', await capture(api))

  // 06: migration previewed, not applied. A plan is read-only, so this state is
  // identical to 05 and gives undo a target to return to.
  const plan = await api.migration.plan({
    from: tagId['technology:ai'],
    to: tagId['it:llm'],
    source: 'archive',
  })
  assert.equal(plan.counts.bookmarks, 1)
  assert.equal(plan.counts.removed, 1)
  assert.equal(plan.counts.added, 1)
  assert.equal(plan.changes[0].before.join(','), 'technology:ai')
  assert.equal(plan.changes[0].after.join(','), 'it:llm')
  await state.checkpoint('06-before-migration', await capture(api))

  // 07: applied. The paper link moves to it:llm; the source tag is archived and
  // keeps a redirect so old exports still resolve.
  clock.tick(1000)
  await api.migration.apply(plan)

  assert.deepEqual((await api.bookmarks.get(saved.paper.bookmark.id)).tag_keys, ['it:llm'])
  const source = await api.tags.get(tagId['technology:ai'])
  assert.equal(source.is_archived, true)
  assert.equal(source.merged_into, 'it:llm')
  assert.equal((await api.tags.resolveKey('technology:ai')).id, tagId['it:llm'])
  await state.checkpoint('07-migrated', await capture(api))

  // undo restores the exact document, revision and timestamps included; redo
  // lands on the same bytes as the first apply.
  await api.migration.undo()
  assert.equal(await api.migration.migratedLast(), null)
  await state.expectState('06-before-migration', await capture(api))

  const replanned = await api.migration.plan({
    from: tagId['technology:ai'],
    to: tagId['it:llm'],
    source: 'archive',
  })
  assert.deepEqual(replanned.counts, plan.counts)
  await api.migration.apply(replanned)
  await state.expectState('07-migrated', await capture(api))

  // 08: housekeeping. Past the retention window the tombstone is gone for good.
  clock.advanceDays(181)
  await api.document.purgeTombstones({ olderThanDays: 180 })
  assert.equal(await api.bookmarks.get(saved.temp.bookmark.id), null)
  await state.checkpoint('08-purged', await capture(api))

  // Search reads the same state.
  assert.equal((await api.search.search('austin'))[0].id, saved.parks.bookmark.id)
  assert.deepEqual(
    (await api.search.search('#it:llm')).map((bookmark) => bookmark.id).sort(),
    [saved.guide.bookmark.id, saved.paper.bookmark.id].sort(),
  )
  assert.deepEqual(
    (await api.search.search('is:untagged')).map((bookmark) => bookmark.id),
    [saved.untagged.bookmark.id],
  )
  assert.deepEqual(
    (await api.search.search('type:technology')).map((bookmark) => bookmark.id),
    [saved.css.bookmark.id],
  )

  // Rejected writes change nothing: the type is in use, and the tag key does not
  // exist. Both are checked before anything is written.
  const beforeFailures = await capture(api)
  await assert.rejects(
    () => api.types.delete('technology'),
    (error) => error.code === 'TYPE_IN_USE' && error.details.tags === 2,
  )
  await assert.rejects(
    () => api.bookmarks.save({ url: 'https://nowhere.example/x', tag_keys: ['it:nope'] }),
    (error) => error.code === 'TAG_NOT_FOUND',
  )
  state.expectUnchanged(beforeFailures, await capture(api))
})
