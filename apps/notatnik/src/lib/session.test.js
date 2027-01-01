import test from 'node:test'
import assert from 'node:assert/strict'
import {
  externalChange,
  isDirty,
  saveLabel,
  serializableDoc,
  sessionSnapshot,
} from './session.js'

const doc = {
  id: 'doc-1',
  name: 'app.js',
  path: 'src/app.js',
  source: { kind: 'disk', handleKey: 'handle-1', workspaceId: 'ws-1' },
  text: 'changed',
  savedText: 'saved',
  eol: 'lf',
  encoding: 'utf-8',
  bom: false,
  language: { id: 'javascript' },
  lastModified: 100,
  readOnly: false,
}

test('dirty state compares the buffer with the last saved text', () => {
  assert.equal(isDirty(doc), true)
  assert.equal(isDirty({ ...doc, text: 'saved' }), false)
  assert.equal(saveLabel(doc), 'Unsaved changes')
  assert.equal(saveLabel({ ...doc, text: 'saved' }), 'Saved')
  assert.equal(saveLabel({ ...doc, readOnly: true }), 'Read-only')
})

test('serialisation keeps content and metadata but no live handle', () => {
  const record = serializableDoc(doc)
  assert.equal(record.id, 'doc-1')
  assert.equal(record.text, 'changed')
  assert.equal(record.savedText, 'saved')
  assert.equal(record.source.handleKey, 'handle-1')
  assert.equal('handle' in record, false)
})

test('external changes compare modification times', () => {
  assert.equal(externalChange(doc, { lastModified: 100, size: 1 }), null)
  assert.deepEqual(externalChange(doc, { lastModified: 200, size: 1 }), {
    changed: true,
    newer: true,
    size: 1,
  })
  assert.equal(externalChange({ ...doc, lastModified: null }, { lastModified: 200 }), null)
})

test('session snapshots store ids, not document bodies', () => {
  const snapshot = sessionSnapshot({
    docs: [doc],
    activeId: 'doc-1',
    workspaces: [{ id: 'ws-1' }],
    activeWorkspaceId: 'ws-1',
  })
  assert.deepEqual(snapshot.docIds, ['doc-1'])
  assert.deepEqual(snapshot.workspaceIds, ['ws-1'])
  assert.equal(snapshot.activeId, 'doc-1')
  assert.equal('docs' in snapshot, false)
})
