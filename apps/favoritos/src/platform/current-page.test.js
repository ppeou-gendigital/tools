// What a click sends to the store: the page URL with the tab title, or the link
// URL with the selected text when there is one.

import test from 'node:test'
import assert from 'node:assert/strict'
import { linkTarget, pageTarget, targetFor } from './current-page.js'

test('a page target prefers the frame URL Chrome reports and keeps the tab title', () => {
  assert.deepEqual(pageTarget({ pageUrl: 'https://example.com/a' }, { title: 'Example' }), {
    url: 'https://example.com/a',
    title: 'Example',
  })
})

test('a page target falls back to the tab URL and an empty title', () => {
  assert.deepEqual(pageTarget({}, { url: 'https://example.com/b' }), {
    url: 'https://example.com/b',
    title: '',
  })
  assert.equal(pageTarget({}, {}), null)
})

test('a link target uses the selected text as its title', () => {
  assert.deepEqual(linkTarget({ linkUrl: 'https://example.com/x', selectionText: '  Read this  ' }), {
    url: 'https://example.com/x',
    title: 'Read this',
  })
  assert.deepEqual(linkTarget({ linkUrl: 'https://example.com/x' }), {
    url: 'https://example.com/x',
    title: '',
  })
  assert.equal(linkTarget({}), null)
})

test('the menu item decides which target is built', () => {
  const info = { menuItemId: 'favoritos.save-page', pageUrl: 'https://example.com/page', linkUrl: 'https://example.com/link' }
  assert.equal(targetFor('favoritos.save-page', info, { title: 'Page' }).url, 'https://example.com/page')
  assert.equal(targetFor('favoritos.save-link', info, {}).url, 'https://example.com/link')
  assert.equal(targetFor('favoritos', info, {}), null)
})
