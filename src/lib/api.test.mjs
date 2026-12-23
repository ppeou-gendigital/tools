// The client is the only place the token is turned into a header; a discovered
// connection has no token, so that header has to disappear rather than go out
// empty.

import test from 'node:test'
import assert from 'node:assert/strict'
import { createClient } from './api.js'

test('a paired client sends X-Token', async () => {
  const seen = []
  const real = globalThis.fetch
  globalThis.fetch = async (url, init) => {
    seen.push(init)
    return { ok: true, text: async () => '{}' }
  }
  try {
    await createClient({ baseUrl: 'http://127.0.0.1:23001', token: 'abc' }).health()
    assert.equal(seen[0].headers['x-token'], 'abc')
  } finally {
    globalThis.fetch = real
  }
})

test('a discovered client sends no token at all', async () => {
  const seen = []
  const real = globalThis.fetch
  globalThis.fetch = async (url, init) => {
    seen.push(init)
    return { ok: true, text: async () => '{}' }
  }
  try {
    await createClient({ baseUrl: 'http://127.0.0.1:23001', token: '' }).health()
    assert.equal('x-token' in seen[0].headers, false)
  } finally {
    globalThis.fetch = real
  }
})
