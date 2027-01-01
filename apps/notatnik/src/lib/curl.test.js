import test from 'node:test'
import assert from 'node:assert/strict'
import { headersToText, parseCurl, parseHeaderText } from './curl.js'

test('parses a DevTools-style cURL command', () => {
  const curl = `curl 'https://example.com/api?q=1' \\
    -H 'accept: application/json' \\
    -H 'cookie: a=b; c=d' \\
    --data-raw '{"hello":"world"}' \\
    --compressed`
  assert.deepEqual(parseCurl(curl), {
    url: 'https://example.com/api?q=1',
    method: 'POST',
    headers: 'accept: application/json\ncookie: a=b; c=d',
    body: '{"hello":"world"}',
  })
})

test('honours explicit methods and basic auth', () => {
  const parsed = parseCurl(
    `curl -X PUT -u user:pass -H "Content-Type: application/json" --data '{}' https://example.com/x`,
  )
  assert.equal(parsed.method, 'PUT')
  assert.equal(parsed.url, 'https://example.com/x')
  assert.equal(parsed.body, '{}')
  assert.equal(parsed.headers.includes('authorization: Basic dXNlcjpwYXNz'), true)
})

test('handles quoted URLs and missing bodies', () => {
  assert.deepEqual(parseCurl(`curl "https://example.com/a b"`), {
    url: 'https://example.com/a b',
    method: 'GET',
    headers: '',
    body: '',
  })
})

test('rejects malformed commands', () => {
  assert.throws(() => parseCurl('wget https://example.com'))
  assert.throws(() => parseCurl('curl'))
  assert.throws(() => parseCurl('curl file:///tmp/a'))
})

test('parses and serialises headers', () => {
  assert.deepEqual(parseHeaderText('Accept: application/json\nX-Test: a:b\nnope'), {
    Accept: 'application/json',
    'X-Test': 'a:b',
  })
  assert.equal(headersToText({ Accept: 'text/plain', 'X-A': '1' }), 'Accept: text/plain\nX-A: 1')
})
