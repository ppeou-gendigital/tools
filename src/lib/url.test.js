import test from 'node:test'
import assert from 'node:assert/strict'
import {
  ensureScheme,
  fileNameFromUrl,
  isFetchable,
  originPattern,
  rewriteRawUrl,
} from './url.js'

test('adds https:// when the scheme is missing', () => {
  assert.equal(ensureScheme('example.com/a.js'), 'https://example.com/a.js')
  assert.equal(ensureScheme('http://example.com'), 'http://example.com')
})

test('rewrites GitHub and GitLab blob pages to raw addresses', () => {
  assert.equal(
    rewriteRawUrl('https://github.com/owner/repo/blob/main/src/app.js'),
    'https://raw.githubusercontent.com/owner/repo/main/src/app.js',
  )
  assert.equal(
    rewriteRawUrl('https://gitlab.com/owner/repo/-/blob/main/README.md'),
    'https://gitlab.com/owner/repo/-/raw/main/README.md',
  )
  assert.equal(
    rewriteRawUrl('https://raw.githubusercontent.com/owner/repo/main/a.js'),
    'https://raw.githubusercontent.com/owner/repo/main/a.js',
  )
})

test('derives file names from URLs', () => {
  assert.equal(fileNameFromUrl('https://example.com/a/b/README.md?raw=1'), 'README.md')
  assert.equal(fileNameFromUrl('https://example.com/'), 'example.com')
})

test('builds origin permission patterns', () => {
  assert.equal(originPattern('https://example.com/a/b'), 'https://example.com/*')
  assert.equal(originPattern('not a url'), null)
})

test('accepts text-like content types', () => {
  assert.equal(isFetchable('text/markdown; charset=utf-8'), true)
  assert.equal(isFetchable('application/json'), true)
  assert.equal(isFetchable('image/png'), false)
})
