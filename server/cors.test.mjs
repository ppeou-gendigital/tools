import assert from 'node:assert/strict'
import test from 'node:test'
import { allowedOrigin, corsHeaders, isExtensionCaller } from './cors.mjs'

test('every browser extension scheme is trusted', () => {
  assert.equal(
    allowedOrigin('chrome-extension://abcdefghijklmnop'),
    'chrome-extension://abcdefghijklmnop',
  )
  assert.equal(
    allowedOrigin('moz-extension://9f1c2b6e-59d0-4b1c-9a4e-2a3f0b7d8c11'),
    'moz-extension://9f1c2b6e-59d0-4b1c-9a4e-2a3f0b7d8c11',
  )
  assert.equal(
    allowedOrigin('safari-web-extension://B1C2D3E4-0000-4000-8000-ABCDEF012345'),
    'safari-web-extension://B1C2D3E4-0000-4000-8000-ABCDEF012345',
  )
})

test('local pages stay allowed for previews and pairing', () => {
  assert.equal(allowedOrigin('http://127.0.0.1:5173'), 'http://127.0.0.1:5173')
  assert.equal(allowedOrigin('http://localhost:5199'), 'http://localhost:5199')
  assert.equal(allowedOrigin('http://127.0.0.1:23001'), 'http://127.0.0.1:23001')
})

test('remote and malformed origins are refused', () => {
  assert.equal(allowedOrigin('https://example.com'), null)
  assert.equal(allowedOrigin('http://192.168.1.10:5173'), null)
  assert.equal(allowedOrigin('chrome-extension:/not-a-scheme'), null)
  assert.equal(allowedOrigin('not a url'), null)
  assert.equal(allowedOrigin(undefined), null)
  assert.equal(allowedOrigin(''), null)
})

test('cors headers echo the allowed origin and keep the token header', () => {
  const headers = corsHeaders('moz-extension://9f1c2b6e')
  assert.equal(headers['access-control-allow-origin'], 'moz-extension://9f1c2b6e')
  assert.match(headers['access-control-allow-headers'], /x-token/)
  assert.equal(headers.vary, 'origin')
  assert.deepEqual(corsHeaders(null), {})
})

test('a conditional store write survives the preflight and its stamp is readable', () => {
  const headers = corsHeaders('chrome-extension://abcdefghijklmnop')
  assert.match(headers['access-control-allow-headers'], /if-match/)
  assert.match(headers['access-control-allow-headers'], /x-local-ops-client/)
  assert.match(headers['access-control-expose-headers'], /etag/)
  assert.match(headers['access-control-expose-headers'], /x-store-updated-at/)
  assert.match(headers['access-control-allow-methods'], /PUT/)
})

test('the client header stands in for Origin only when Origin is absent', () => {
  assert.equal(isExtensionCaller('chrome-extension://abc', null), true)
  assert.equal(isExtensionCaller(undefined, 'extension'), true)
  assert.equal(isExtensionCaller(undefined, 'Extension'), true)
  assert.equal(isExtensionCaller(null, 'extension'), true)
  assert.equal(isExtensionCaller('http://localhost:5173', 'extension'), false)
  assert.equal(isExtensionCaller(undefined, null), false)
  assert.equal(isExtensionCaller(undefined, 'page'), false)
  assert.equal(isExtensionCaller('null', 'extension'), false)
  assert.equal(isExtensionCaller('https://evil.example', 'extension'), false)
})
