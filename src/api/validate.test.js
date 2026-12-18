// One valid document, then one mutation per invariant. Each failure names the
// JSON pointer and the code, because an import has to report all of them at once.

import test from 'node:test'
import assert from 'node:assert/strict'
import { assertDocument, validateDocument } from './validate.js'
import { createTestApi } from './fixtures/api.js'
import { CODES } from '../shared/errors.js'

const AT = '2026-12-17T09:00:00.000Z'

async function makeDoc() {
  const { api } = createTestApi()
  await api.types.create({ key: 'it', name: 'IT', icon: 'server', color_token: 'cyan', sort_order: 10 })
  const { tag } = await api.tags.create({ type_key: 'it', label: 'llm' })
  const { bookmark } = await api.bookmarks.save({
    url: 'https://example.com/a',
    title: 'A',
    tag_keys: ['it:llm'],
  })
  return { doc: await api.document.toDocument(), tagId: tag.id, bookmarkId: bookmark.id }
}

function errorAt(result, path, code) {
  return result.errors.some((error) => error.path === path && error.code === code)
}

test('a document built through the API validates', async () => {
  const { doc } = await makeDoc()
  const result = validateDocument(doc)
  assert.deepEqual(result.errors, [])
  assert.equal(result.ok, true)
})

test('an unsupported schema version is reported at the root field', async () => {
  const { doc } = await makeDoc()
  doc.schema_version = '2.0.0'
  const result = validateDocument(doc)
  assert.equal(errorAt(result, '/schema_version', 'schema_version'), true)
})

test('a record whose key differs from its map key is rejected', async () => {
  const { doc, tagId } = await makeDoc()
  doc.tags[tagId].id = '01a2833a-de38-7000-8000-0000000000ff'
  const result = validateDocument(doc)
  assert.equal(errorAt(result, `/tags/${tagId}/id`, 'key_mismatch'), true)
})

test('a tag pointing at a missing type is rejected', async () => {
  const { doc, tagId } = await makeDoc()
  delete doc.types.it
  const result = validateDocument(doc)
  assert.equal(errorAt(result, `/tags/${tagId}/type_key`, 'unknown_type'), true)
})

test('a tag using a deleted type is rejected', async () => {
  const { doc, tagId } = await makeDoc()
  doc.types.it.deleted_at = AT
  const result = validateDocument(doc)
  assert.equal(errorAt(result, `/tags/${tagId}/type_key`, 'type_tombstoned'), true)
  assert.equal(errorAt(result, '/types/it', 'type_in_use'), true)
})

test('two live tags cannot share a full key', async () => {
  const { doc, tagId } = await makeDoc()
  const clone = structuredClone(doc.tags[tagId])
  clone.id = '01a2833a-de38-7000-8000-00000000000c1'
  doc.tags[clone.id] = clone
  const result = validateDocument(doc)
  assert.equal(errorAt(result, `/tags/${clone.id}`, 'duplicate_full_key'), true)
})

test('a redirect into nothing and a redirect cycle are both rejected', async () => {
  const { doc, tagId } = await makeDoc()
  doc.tags[tagId].merged_into = 'it:nope'
  doc.tags[tagId].is_archived = true
  assert.equal(errorAt(validateDocument(doc), `/tags/${tagId}/merged_into`, 'bad_redirect'), true)

  const second = structuredClone(doc.tags[tagId])
  second.id = '01a2833a-de38-7000-8000-00000000000c2'
  second.label = 'other'
  second.merged_into = 'it:llm'
  doc.tags[second.id] = second
  doc.tags[tagId].merged_into = 'it:other'
  assert.equal(errorAt(validateDocument(doc), `/tags/${tagId}/merged_into`, 'bad_redirect'), true)
})

test('a bookmark key that resolves to nothing is rejected at its index', async () => {
  const { doc, bookmarkId } = await makeDoc()
  doc.bookmarks[bookmarkId].tag_keys = ['it:llm', 'it:nope']
  const result = validateDocument(doc)
  assert.equal(errorAt(result, `/bookmarks/${bookmarkId}/tag_keys/1`, 'unresolved_tag_key'), true)
})

test('duplicate tag keys and a bad revision are rejected', async () => {
  const { doc, bookmarkId } = await makeDoc()
  doc.bookmarks[bookmarkId].tag_keys = ['it:llm', 'it:llm']
  doc.revision = -1
  const result = validateDocument(doc)
  assert.equal(errorAt(result, `/bookmarks/${bookmarkId}/tag_keys`, 'duplicate'), true)
  assert.equal(errorAt(result, '/revision', 'revision'), true)
})

test('updated_at may only be null while nothing has been written', async () => {
  const { doc } = await makeDoc()
  doc.updated_at = null
  assert.equal(errorAt(validateDocument(doc), '/updated_at', 'bad_timestamp'), true)
})

test('assertDocument throws one error carrying every problem', async () => {
  const { doc, tagId } = await makeDoc()
  doc.tags[tagId].type_key = 'missing'
  doc.bookmarks[Object.keys(doc.bookmarks)[0]].tag_keys = ['it:nope']

  assert.throws(
    () => assertDocument(doc),
    (error) => {
      assert.equal(error.code, CODES.DOCUMENT_INVALID)
      assert.ok(error.details.length >= 2)
      return true
    },
  )
})

test('a redirect chain may use three hops but not four', async () => {
  const { doc } = await makeDoc()
  const base = {
    type_key: 'it',
    is_archived: false,
    merged_into: null,
    updated_at: AT,
    deleted_at: null,
  }
  const chain = ['b', 'c', 'd', 'e']
  for (const label of chain) {
    doc.tags[`01a2833a-de38-7000-8000-00000000000${label}`] = {
      ...base,
      id: `01a2833a-de38-7000-8000-00000000000${label}`,
      label,
    }
  }
  const [tagId] = Object.keys(doc.tags)
  const keyOf = (label) => `it:${label}`

  // tag -> b -> c -> d -> e is four redirects.
  doc.tags[tagId].merged_into = keyOf('b')
  doc.tags[`01a2833a-de38-7000-8000-00000000000b`].merged_into = keyOf('c')
  doc.tags[`01a2833a-de38-7000-8000-00000000000c`].merged_into = keyOf('d')
  doc.tags[`01a2833a-de38-7000-8000-00000000000d`].merged_into = keyOf('e')
  assert.equal(errorAt(validateDocument(doc), `/tags/${tagId}/merged_into`, 'bad_redirect'), true)

  // Dropping the fourth link leaves a valid three-hop chain.
  doc.tags[`01a2833a-de38-7000-8000-00000000000d`].merged_into = null
  assert.equal(validateDocument(doc).ok, true)
})

test('a tombstone may keep a redirect that no longer resolves', async () => {
  const { doc } = await makeDoc()
  const tombstone = {
    id: '01a2833a-de38-7000-8000-0000000000ab',
    type_key: 'it',
    label: 'gone',
    is_archived: true,
    merged_into: 'it:vanished',
    updated_at: AT,
    deleted_at: AT,
  }
  doc.tags[tombstone.id] = tombstone

  const result = validateDocument(doc)
  assert.equal(result.ok, true)
})
