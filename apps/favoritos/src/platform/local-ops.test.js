// Finding the local-ops service and moving the store bytes: what the probe
// accepts, and how a read or a write reports its stamp.

import test from 'node:test'
import assert from 'node:assert/strict'
import {
  DEFAULT_LOCAL_OPS_URL,
  LocalOpsError,
  STORE_NAME,
  createLocalOps,
  discoverLocalOps,
  storeUrl,
} from './local-ops.js'

const CONNECTION = { baseUrl: 'http://127.0.0.1:23001', token: '' }

function response({ status = 200, body = '', headers = {} } = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (name) => headers[String(name).toLowerCase()] ?? null },
    text: async () => body,
  }
}

function stubFetch(handler) {
  const calls = []
  return {
    calls,
    fetchImpl: async (url, init = {}) => {
      calls.push({ url: String(url), init })
      return handler(String(url), init)
    },
  }
}

test('the default base URL is the one the server prints', () => {
  assert.equal(DEFAULT_LOCAL_OPS_URL, 'http://127.0.0.1:23001')
  assert.equal(storeUrl(CONNECTION), `http://127.0.0.1:23001/api/store/${STORE_NAME}`)
})

test('discovery takes the first port that answers as local-ops', async () => {
  const tried = []
  const found = await discoverLocalOps({
    ports: [23001, 23002],
    timeout: 50,
    fetchImpl: async (url) => {
      tried.push(String(url))
      if (String(url).includes(':23002/')) {
        return response({ body: '{"app":"local-ops"}' })
      }
      throw new TypeError('Failed to fetch')
    },
  })

  assert.deepEqual(found, { baseUrl: 'http://127.0.0.1:23002', token: '' })
  assert.deepEqual(tried, ['http://127.0.0.1:23001/api/ping', 'http://127.0.0.1:23002/api/ping'])
})

test('a 200 that does not name local-ops is not the server', async () => {
  for (const body of ['{"app":"something-else"}', 'not json', '']) {
    const found = await discoverLocalOps({
      ports: [23001],
      timeout: 50,
      fetchImpl: async () => response({ body }),
    })
    assert.equal(found, null, `body ${JSON.stringify(body)} must not be adopted`)
  }
})

test('discovery reports nothing when no port answers', async () => {
  const found = await discoverLocalOps({
    ports: [23001],
    timeout: 50,
    fetchImpl: async () => response({ status: 401 }),
  })
  assert.equal(found, null)
})

test('a read sends the extension header and returns the ETag stamp', async () => {
  const { calls, fetchImpl } = stubFetch(() =>
    response({
      body: '{"kind":"favoritos-sync"}',
      headers: { etag: '"abc123"', 'x-store-updated-at': '2026-12-23T10:00:00.000Z' },
    }),
  )

  const stored = await createLocalOps({ fetchImpl }).read(CONNECTION)
  assert.equal(calls[0].url, 'http://127.0.0.1:23001/api/store/favoritos')
  assert.equal(calls[0].init.headers['x-local-ops-client'], 'extension')
  assert.equal(calls[0].init.headers['x-token'], undefined)
  assert.deepEqual(stored, {
    text: '{"kind":"favoritos-sync"}',
    stamp: 'abc123',
    updatedAt: '2026-12-23T10:00:00.000Z',
    bytes: 25,
  })
})

test('a store that was never written reads as null', async () => {
  const { fetchImpl } = stubFetch(() => response({ status: 404, body: '{"error":"No such store"}' }))
  assert.equal(await createLocalOps({ fetchImpl }).read(CONNECTION), null)
})

test('a write sends If-Match when it has a stamp and returns the new one', async () => {
  const { calls, fetchImpl } = stubFetch(() =>
    response({ body: '{"stamp":"next","updatedAt":"2026-12-23T11:00:00.000Z","bytes":12}' }),
  )

  const saved = await createLocalOps({ fetchImpl }).write(CONNECTION, '{"a":1}', { ifMatch: 'now' })
  assert.equal(calls[0].init.method, 'PUT')
  assert.equal(calls[0].init.headers['if-match'], '"now"')
  assert.deepEqual(saved, {
    stamp: 'next',
    updatedAt: '2026-12-23T11:00:00.000Z',
    bytes: 12,
  })
})

test('a first write sends no If-Match at all', async () => {
  const { calls, fetchImpl } = stubFetch(() => response({ body: '{"stamp":"first","bytes":7}' }))
  await createLocalOps({ fetchImpl }).write(CONNECTION, '{"a":1}')
  assert.equal(calls[0].init.headers['if-match'], undefined)
})

test('a stale If-Match is a conflict carrying the current stamp', async () => {
  const { fetchImpl } = stubFetch(() =>
    response({
      status: 409,
      body: '{"error":"stale","details":{"stamp":"current"}}',
      headers: { etag: '"also-current"' },
    }),
  )

  await assert.rejects(
    () => createLocalOps({ fetchImpl }).write(CONNECTION, '{}', { ifMatch: 'old' }),
    (error) => error instanceof LocalOpsError && error.code === 'conflict' && error.stamp === 'current',
  )
})

test('an unreachable server is an offline error', async () => {
  const { fetchImpl } = stubFetch(() => {
    throw new TypeError('Failed to fetch')
  })

  await assert.rejects(
    () => createLocalOps({ fetchImpl }).read(CONNECTION),
    (error) => error instanceof LocalOpsError && error.code === 'offline',
  )
})
