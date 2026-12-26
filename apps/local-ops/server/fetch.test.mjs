import test from 'node:test'
import assert from 'node:assert/strict'
import { proxyFetch, sanitizeRequestHeaders } from './fetch.mjs'

test('fetches text and returns metadata', async () => {
  let request
  const fake = async (url, options) => {
    request = { url, options }
    return new Response('hello', {
      status: 200,
      headers: { 'content-type': 'text/plain; charset=utf-8', 'x-test': '1' },
    })
  }
  const result = await proxyFetch(
    {
      url: 'http://internal.example/a',
      method: 'POST',
      headers: { Authorization: 'Bearer x', Host: 'bad' },
      body: 'payload',
    },
    fake,
  )
  assert.equal(request.url, 'http://internal.example/a')
  assert.equal(request.options.method, 'POST')
  assert.equal(request.options.body, 'payload')
  assert.equal(request.options.headers.Host, undefined)
  assert.equal(request.options.headers.Authorization, 'Bearer x')
  assert.equal(result.text, 'hello')
  assert.equal(result.status, 200)
  assert.equal(result.headers['x-test'], '1')
  assert.equal(result.finalUrl, 'http://internal.example/a')
})

test('returns error pages as text instead of throwing', async () => {
  const fake = async () =>
    new Response('<h1>Not found</h1>', {
      status: 404,
      statusText: 'Not Found',
      headers: { 'content-type': 'text/html' },
    })
  const result = await proxyFetch({ url: 'http://internal.example/missing' }, fake)
  assert.equal(result.ok, false)
  assert.equal(result.status, 404)
  assert.equal(result.text, '<h1>Not found</h1>')
})

test('rejects invalid and non-text responses', async () => {
  await assert.rejects(() => proxyFetch({ url: 'file:///etc/passwd' }), /http and https/)
  await assert.rejects(() => proxyFetch({ url: 'not a url' }), /Invalid URL/)
  const binary = async () =>
    new Response(new Uint8Array([1, 2, 3]), {
      headers: { 'content-type': 'image/png' },
    })
  await assert.rejects(
    () => proxyFetch({ url: 'http://internal.example/img' }, binary),
    /not text/,
  )
})

test('caps the response size', async () => {
  const big = async () =>
    new Response('x'.repeat(4096), { headers: { 'content-type': 'text/plain' } })
  await assert.rejects(
    () => proxyFetch({ url: 'http://internal.example/big', maxBytes: 1024 }, big),
    /larger/,
  )
})

test('sanitises hop-by-hop headers', () => {
  assert.deepEqual(
    sanitizeRequestHeaders({
      Host: 'evil',
      'Content-Length': '10',
      Connection: 'close',
      'X-Test': 'ok',
    }),
    { 'X-Test': 'ok' },
  )
})
