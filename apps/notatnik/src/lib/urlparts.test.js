import test from 'node:test'
import assert from 'node:assert/strict'
import { buildUrl, decodeComponent, parseQuery, parseUrl } from './urlparts.js'

test('parseUrl splits a CTA link into parts without normalising it', () => {
  const parsed = parseUrl(
    'https://shop.example.com:8443/checkout/cart?selSKU=21478916&ctry=US&lang=EN#step-2',
  )
  assert.equal(parsed.scheme, 'https')
  assert.equal(parsed.host, 'shop.example.com')
  assert.equal(parsed.port, '8443')
  assert.equal(parsed.path, '/checkout/cart')
  assert.equal(parsed.query, 'selSKU=21478916&ctry=US&lang=EN')
  assert.equal(parsed.fragment, 'step-2')
  assert.deepEqual(
    parsed.params.map((param) => [param.key, param.value]),
    [
      ['selSKU', '21478916'],
      ['ctry', 'US'],
      ['lang', 'EN'],
    ],
  )
  assert.equal(parsed.isAbsolute, true)
})

test('parseUrl keeps duplicates, empty values and flags', () => {
  const parsed = parseUrl('https://a.test/?tag=x&tag=y&q=&debug&utm=1')
  const tags = parsed.params.filter((param) => param.key === 'tag')
  assert.equal(tags.length, 2)
  assert.deepEqual(
    tags.map((param) => param.raw),
    ['tag=x', 'tag=y'],
  )
  const empty = parsed.params.find((param) => param.key === 'q')
  assert.equal(empty.value, '')
  assert.equal(empty.hasEquals, true)
  const flag = parsed.params.find((param) => param.key === 'debug')
  assert.equal(flag.value, null)
  assert.equal(flag.hasEquals, false)
})

test('parseUrl keeps the bytes that new URL() would rewrite', () => {
  const parsed = parseUrl('https://a.test/p?q=a%20b&r=a+b&s=%2F&t=%zz')
  const byKey = Object.fromEntries(parsed.params.map((param) => [param.key, param]))
  assert.equal(byKey.q.rawValue, 'a%20b')
  assert.equal(byKey.q.value, 'a b')
  assert.equal(byKey.r.value, 'a b')
  assert.equal(byKey.s.value, '/')
  // Malformed escape stays literal rather than throwing.
  assert.equal(byKey.t.value, '%zz')
})

test('parseUrl treats host:port as a host, not a scheme', () => {
  const parsed = parseUrl('example.com:8080/x?y=1')
  assert.equal(parsed.scheme, '')
  assert.equal(parsed.host, 'example.com')
  assert.equal(parsed.port, '8080')
  assert.equal(parsed.path, '/x')
})

test('parseUrl handles IPv6, userinfo, relative and fragment routes', () => {
  const ipv6 = parseUrl('http://user:pw@[::1]:3000/path')
  assert.equal(ipv6.userinfo, 'user:pw')
  assert.equal(ipv6.host, '[::1]')
  assert.equal(ipv6.port, '3000')

  const relative = parseUrl('/checkout?plan=pro')
  assert.equal(relative.host, '')
  assert.equal(relative.path, '/checkout')
  assert.equal(relative.params[0].value, 'pro')

  const hashRoute = parseUrl('https://app.test/#/cart?sku=1&qty=2')
  assert.equal(hashRoute.fragmentPath, '/cart')
  assert.equal(hashRoute.fragmentParams.length, 2)
  assert.equal(hashRoute.fragmentParams[0].key, 'sku')
})

test('parseUrl tolerates empty and trailing separators', () => {
  assert.equal(parseUrl('').ok, false)
  const trailing = parseUrl('https://a.test/?a=1&')
  assert.equal(trailing.trailingSeparator, true)
  assert.equal(trailing.params.length, 1)
})

test('buildUrl round-trips and can sort the query', () => {
  const raw = 'https://a.test/p?b=2&a=1#frag'
  assert.equal(buildUrl(parseUrl(raw)), raw)
  assert.equal(buildUrl(parseUrl(raw), { sort: true }), 'https://a.test/p?a=1&b=2#frag')
})

test('parseQuery and decodeComponent stay tolerant', () => {
  assert.deepEqual(parseQuery('').params, [])
  assert.equal(decodeComponent('100%25'), '100%')
  assert.equal(decodeComponent('%E0%A4%A'), '%E0%A4%A')
  assert.equal(decodeComponent('a+b', { plusAsSpace: true }), 'a b')
})
