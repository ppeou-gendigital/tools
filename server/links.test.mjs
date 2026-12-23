import test from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULT_APP, LINK_APPS, createLinks, parseLinkOpen } from './links.mjs'

test('parseLinkOpen normalises an http link and defaults to Firefox', () => {
  assert.deepEqual(parseLinkOpen({ url: 'http://10.10.1.21:32400' }), {
    url: 'http://10.10.1.21:32400/',
    app: DEFAULT_APP,
  })
})

test('parseLinkOpen keeps a trailing slash and an explicit app', () => {
  assert.deepEqual(parseLinkOpen({ url: 'http://10.10.1.21:8866/', app: 'Firefox' }), {
    url: 'http://10.10.1.21:8866/',
    app: 'Firefox',
  })
})

test('parseLinkOpen refuses anything but http(s)', () => {
  for (const url of ['', '  ', 'file:///etc/passwd', 'javascript:alert(1)', 'not a url']) {
    assert.throws(() => parseLinkOpen({ url }), { status: 400 }, url)
  }
  assert.throws(() => parseLinkOpen({}), { status: 400 })
})

test('parseLinkOpen only accepts a known app, so no flags can be smuggled in', () => {
  assert.ok(LINK_APPS.includes('Firefox'))
  assert.throws(() => parseLinkOpen({ url: 'http://x', app: 'Firefox --headless' }), {
    status: 400,
  })
  assert.throws(() => parseLinkOpen({ url: 'http://x', app: '/bin/sh' }), { status: 400 })
})

test('createLinks opens the URL in the app as one argv element', async () => {
  const calls = []
  const links = createLinks({
    launch: async (bin, args) => {
      calls.push([bin, ...args])
      return { code: 0 }
    },
  })

  const result = await links.open({ url: 'http://10.10.1.246/', app: 'Firefox' })
  assert.deepEqual(result, { ok: true, url: 'http://10.10.1.246/', app: 'Firefox' })
  assert.deepEqual(calls, [['/usr/bin/open', '-a', 'Firefox', 'http://10.10.1.246/']])
})

test('createLinks reports the first line of the open error', async () => {
  const links = createLinks({
    launch: async () => ({
      code: 1,
      out: '',
      err: "Unable to find application named 'Firefox'\nmore detail",
    }),
  })
  await assert.rejects(() => links.open({ url: 'http://10.10.1.244/' }), {
    status: 500,
    message: "Unable to find application named 'Firefox'",
  })
})
