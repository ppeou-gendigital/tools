// The bar has to answer one question before it can draw itself: does the store
// already hold this page? The answer comes from the canonical URL, the same one
// a save would write.

import test from 'node:test'
import assert from 'node:assert/strict'
import { savedBookmarkFor } from './tabSave.js'

const bookmark = (over = {}) => ({ id: 'b1', url: 'https://example.com/a', deleted_at: null, ...over })

test('matches through the canonical form a save would write', () => {
  const saved = bookmark()
  assert.equal(savedBookmarkFor([saved], 'https://Example.com:443/a/?utm_source=newsletter'), saved)
})

test('a trailing slash is the same page', () => {
  const saved = bookmark()
  assert.equal(savedBookmarkFor([saved], 'https://example.com/a/'), saved)
})

test('a different path is not saved', () => {
  assert.equal(savedBookmarkFor([bookmark()], 'https://example.com/b'), null)
})

test('a tombstone is not a save', () => {
  const removed = bookmark({ deleted_at: '2026-01-01T00:00:00.000Z' })
  assert.equal(savedBookmarkFor([removed], 'https://example.com/a'), null)
})

test('an unsupported URL is never saved, whatever the store holds', () => {
  assert.equal(savedBookmarkFor([bookmark()], 'chrome://newtab'), null)
  assert.equal(savedBookmarkFor([bookmark()], 'file:///Users/me/notes.md'), null)
  assert.equal(savedBookmarkFor([bookmark()], undefined), null)
})
