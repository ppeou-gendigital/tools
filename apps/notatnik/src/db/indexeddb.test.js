import test from 'node:test'
import assert from 'node:assert/strict'
import 'fake-indexeddb/auto'
import { createIndexedDb, STORE_NAMES } from './indexeddb.js'

test('indexeddb stores documents, handles and the session', async () => {
  const db = createIndexedDb()
  assert.deepEqual(STORE_NAMES, ['docs', 'handles', 'workspaces', 'recents', 'compares', 'session'])

  await db.clear('docs')
  await db.clear('session')
  await db.put('docs', { id: 'doc-1', name: 'a.js', text: 'const a = 1' })
  await db.put('docs', { id: 'doc-2', name: 'b.js', text: 'const b = 2' })

  const docs = await db.all('docs')
  assert.equal(docs.length, 2)
  assert.equal((await db.get('docs', 'doc-1')).name, 'a.js')

  await db.put('session', { key: 'main', activeId: 'doc-1' })
  assert.equal((await db.get('session', 'main')).activeId, 'doc-1')

  await db.del('docs', 'doc-1')
  assert.equal((await db.get('docs', 'doc-1')), undefined)
  assert.equal((await db.all('docs')).length, 1)

  await db.putMany('recents', [{ id: 'r1' }, { id: 'r2' }])
  assert.equal((await db.all('recents')).length, 2)
  await db.delMany('recents', ['r1', 'r2'])
  assert.equal((await db.all('recents')).length, 0)

  await db.close()
})
