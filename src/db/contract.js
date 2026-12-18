// The persistence contract, run against every adapter. The memory adapter runs
// it on every `npm run test:model`; the IndexedDB adapter runs the same file
// under fake-indexeddb. Anything true of one must be true of the other.

import test from 'node:test'
import assert from 'node:assert/strict'

function bookmark(overrides = {}) {
  return {
    id: overrides.id ?? '01a2833a-de38-7000-8000-000000000001',
    url: 'https://example.com/a',
    url_hash: 'a'.repeat(64),
    title: 'A',
    description: null,
    tag_keys: [],
    created_at: '2026-12-17T09:00:00.000Z',
    updated_at: '2026-12-17T09:00:00.000Z',
    last_opened_at: null,
    open_count: 0,
    deleted_at: null,
    ...overrides,
  }
}

export function runContract(create, { label = 'store' } = {}) {
  const name = (title) => `${label}: ${title}`

  test(name('get and put return clones, so callers cannot mutate the store'), async () => {
    const store = create()
    const record = bookmark()
    await store.put('bookmarks', record)
    record.title = 'mutated after put'

    const first = await store.get('bookmarks', bookmark().id)
    assert.equal(first.title, 'A')
    first.title = 'mutated after get'
    assert.equal((await store.get('bookmarks', bookmark().id)).title, 'A')
  })

  test(name('put stores by the adapter key field'), async () => {
    const store = create()
    await store.put('types', { key: 'it', name: 'IT' })
    assert.equal((await store.get('types', 'it')).name, 'IT')
    assert.equal((await store.list('types')).length, 1)
    assert.equal(await store.remove('types', 'it'), true)
    assert.equal(await store.get('types', 'it'), null)
    assert.equal(await store.remove('types', 'it'), false)
  })

  test(name('list orders by primary key and honours limit and direction'), async () => {
    const store = create()
    for (const id of ['03', '01', '02']) {
      await store.put('tags', { id, label: id, type_key: 'it', deleted_at: null })
    }
    assert.deepEqual((await store.list('tags')).map((tag) => tag.id), ['01', '02', '03'])
    assert.deepEqual((await store.list('tags', { limit: 2 })).map((tag) => tag.id), ['01', '02'])
    assert.deepEqual(
      (await store.list('tags', { descending: true, limit: 2 })).map((tag) => tag.id),
      ['03', '02'],
    )
  })

  test(name('an index answers equality and range queries'), async () => {
    const store = create()
    await store.put('bookmarks', bookmark({ id: 'b1', url_hash: 'a'.repeat(64), updated_at: '2026-12-17T09:00:01.000Z' }))
    await store.put('bookmarks', bookmark({ id: 'b2', url_hash: 'b'.repeat(64), updated_at: '2026-12-17T09:00:02.000Z' }))
    await store.put('bookmarks', bookmark({ id: 'b3', url_hash: 'c'.repeat(64), updated_at: '2026-12-17T09:00:03.000Z' }))

    assert.deepEqual(
      (await store.list('bookmarks', { index: 'url_hash', range: { eq: 'b'.repeat(64) } })).map((row) => row.id),
      ['b2'],
    )
    assert.deepEqual(
      (await store.list('bookmarks', { index: 'updated_at', range: { gte: '2026-12-17T09:00:02.000Z' } })).map(
        (row) => row.id,
      ),
      ['b2', 'b3'],
    )
    assert.deepEqual(
      (await store.list('bookmarks', { index: 'updated_at', range: { lt: '2026-12-17T09:00:03.000Z' } })).map(
        (row) => row.id,
      ),
      ['b1', 'b2'],
    )
  })

  test(name('the tag_keys index is multiEntry'), async () => {
    const store = create()
    await store.put('bookmarks', bookmark({ id: 'b1', tag_keys: ['it:llm', 'project:x'] }))
    await store.put('bookmarks', bookmark({ id: 'b2', tag_keys: ['it:llm'] }))
    assert.deepEqual(
      (await store.list('bookmarks', { index: 'tag_keys', range: { eq: 'it:llm' } })).map((row) => row.id),
      ['b1', 'b2'],
    )
  })

  test(name('a thrown transaction leaves every store exactly as it was'), async () => {
    const store = create()
    await store.put('tags', { id: 't1', type_key: 'it', label: 'llm', deleted_at: null })

    await assert.rejects(
      () =>
        store.transaction(async (tx) => {
          await tx.put('tags', { id: 't2', type_key: 'it', label: 'x', deleted_at: null })
          await tx.put('bookmarks', bookmark({ id: 'b1' }))
          throw new Error('boom')
        }),
      /boom/,
    )

    assert.equal(await store.get('tags', 't2'), null)
    assert.equal(await store.get('bookmarks', 'b1'), null)
    assert.equal((await store.list('tags')).length, 1)
  })

  test(name('a resolved transaction commits and returns its value'), async () => {
    const store = create()
    const value = await store.transaction(async (tx) => {
      await tx.put('tags', { id: 't1', type_key: 'it', label: 'llm', deleted_at: null })
      return 'done'
    })
    assert.equal(value, 'done')
    assert.equal((await store.get('tags', 't1')).label, 'llm')
  })

  test(name('nested transactions are refused instead of silently flattened'), async () => {
    const store = create()
    await assert.rejects(
      () => store.transaction(() => store.transaction(() => 'inner')),
      /nested transaction/,
    )
  })

  test(name('dump is sorted and cloned'), async () => {
    const store = create()
    await store.put('tags', { id: 'b', label: 'b' })
    await store.put('tags', { id: 'a', label: 'a' })
    const dump = await store.dump()
    assert.deepEqual(dump.tags.map(([key]) => key), ['a', 'b'])
    assert.equal(dump.tags[0][1].label, 'a')
    dump.tags[0][1].label = 'mutated'
    assert.equal((await store.get('tags', 'a')).label, 'a')
  })

  test(name('finders answer from every record, tombstones included'), async () => {
    const store = create()
    await store.put('bookmarks', bookmark({ id: 'b1', url_hash: 'a'.repeat(64), tag_keys: ['it:llm'], deleted_at: '2026-12-18T09:00:00.000Z' }))
    await store.put('tags', { id: 't1', type_key: 'it', label: 'llm' })

    assert.equal((await store.findBookmarkByUrlHash('a'.repeat(64))).id, 'b1')
    assert.equal(await store.findBookmarkByUrlHash('f'.repeat(64)), null)
    assert.equal((await store.findTagByFullKey('it:llm')).id, 't1')
    assert.equal(await store.findTagByFullKey('it:nope'), null)
    assert.deepEqual((await store.findBookmarksByTagKey('it:llm')).map((row) => row.id), ['b1'])
  })

  test(name('meta round-trips values, including null'), async () => {
    const store = create()
    await store.setMeta('revision', 7)
    await store.setMeta('base', null)
    assert.equal(await store.getMeta('revision'), 7)
    assert.equal(await store.getMeta('base'), null)
    assert.equal(await store.getMeta('missing'), null)
  })

  test(name('meta appears in dump as raw values, like the other stores'), async () => {
    const store = create()
    await store.setMeta('revision', 3)
    const dump = await store.dump()
    assert.deepEqual(dump.meta, [['revision', 3]])
  })
}
