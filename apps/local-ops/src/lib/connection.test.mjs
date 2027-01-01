// Pairing and discovery: the paste forms, and the probe that finds a server on
// the default port without a token.

import test from 'node:test'
import assert from 'node:assert/strict'
import { discoverServer, parseConnection } from './connection.js'

const TOKEN = 'a'.repeat(48)

test('the URL, the bare token and a base URL all parse', () => {
  assert.deepEqual(parseConnection(`http://127.0.0.1:23001/?t=${TOKEN}`), {
    baseUrl: 'http://127.0.0.1:23001',
    token: TOKEN,
  })
  assert.deepEqual(parseConnection(TOKEN), {
    baseUrl: 'http://127.0.0.1:23001',
    token: TOKEN,
  })
  assert.deepEqual(parseConnection(TOKEN, 'http://127.0.0.1:7690'), {
    baseUrl: 'http://127.0.0.1:7690',
    token: TOKEN,
  })
})

test('a URL without a token is not a pairing', () => {
  assert.equal(parseConnection('http://127.0.0.1:23001/'), null)
  assert.equal(parseConnection('nonsense'), null)
})

test('discovery takes the first port that answers ping', async () => {
  const tried = []
  const found = await discoverServer({
    ports: [23001, 23002, 23003],
    timeout: 50,
    fetchImpl: async (url) => {
      tried.push(String(url))
      if (String(url).includes(':23002/')) {
        return { ok: true, text: async () => '{"app":"local-ops"}' }
      }
      throw new TypeError('Failed to fetch')
    },
  })

  assert.equal(found, 'http://127.0.0.1:23002')
  assert.deepEqual(tried, ['http://127.0.0.1:23001/api/ping', 'http://127.0.0.1:23002/api/ping'])
})

test('discovery reports nothing when no port answers', async () => {
  const found = await discoverServer({
    ports: [23001],
    timeout: 50,
    fetchImpl: async () => ({ ok: false, text: async () => '{}' }),
  })
  assert.equal(found, null)
})

test('a 200 that does not name local-ops is not the server', async () => {
  // The probe runs before pairing, so it must not adopt whatever else happens
  // to answer on the port: only the app that says it is local-ops counts.
  for (const body of ['{"app":"something-else"}', 'not json', '']) {
    const found = await discoverServer({
      ports: [23001],
      timeout: 50,
      fetchImpl: async () => ({ ok: true, text: async () => body }),
    })
    assert.equal(found, null, `body ${JSON.stringify(body)} must not be adopted`)
  }
})
