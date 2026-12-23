// The URL the favicon service is asked for. The encoding matters: a page URL
// carries slashes, spaces and often a query of its own, and it must survive as
// one parameter.

import test from 'node:test'
import assert from 'node:assert/strict'
import { FAVICON_SIZE, faviconFor } from './favicon.js'

const getURL = (path) => `chrome-extension://abcdefghijklmnop/${path.replace(/^\/+/, '')}`

test('builds the extension favicon URL with the page URL encoded once', () => {
  assert.equal(
    faviconFor('https://example.com/a?b=1&c=two words', { getURL }),
    'chrome-extension://abcdefghijklmnop/_favicon/?pageUrl=https%3A%2F%2Fexample.com%2Fa%3Fb%3D1%26c%3Dtwo+words&size=32',
  )
})

test('the size defaults to 32 and can be asked for explicitly', () => {
  assert.equal(FAVICON_SIZE, 32)
  assert.match(faviconFor('https://example.com/', { getURL }), /[?&]size=32$/)
  assert.match(faviconFor('https://example.com/', { getURL, size: 64 }), /[?&]size=64$/)
})

test('http is a page too', () => {
  assert.match(faviconFor('http://localhost:4501/drafts/hero-homepage', { getURL }), /pageUrl=http%3A/)
})

test('no extension runtime means no favicon URL, not an error', () => {
  assert.equal(faviconFor('https://example.com/', {}), null)
  assert.equal(faviconFor('https://example.com/', { getURL: undefined }), null)
  assert.equal(faviconFor('https://example.com/', { getURL: () => '' }), null)
})

test('only http(s) pages have a favicon to look up', () => {
  for (const url of ['chrome://newtab/', 'file:///Users/me/notes.md', 'javascript:void(0)', '', null]) {
    assert.equal(faviconFor(url, { getURL }), null)
  }
})
