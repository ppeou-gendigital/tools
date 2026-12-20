import assert from 'node:assert/strict'
import test from 'node:test'

const sent = []
const responses = []

globalThis.chrome = {
  runtime: {
    id: 'test-extension',
    lastError: null,
    getURL: (path) => `chrome-extension://test-extension/${path}`,
    sendMessage(message, callback) {
      sent.push(message)
      const next = responses.shift()
      if (next?.error) {
        globalThis.chrome.runtime.lastError = { message: next.error }
        callback()
        globalThis.chrome.runtime.lastError = null
        return
      }
      callback(next?.response)
    },
  },
}

const { sendDeviceMessage, loadCatalog } = await import('./client.js')

test('a successful message returns the worker response', async () => {
  sent.length = 0
  responses.push({ response: { ok: true, state: { mode: 'emulate' } } })
  const response = await sendDeviceMessage(
    { type: 'device:state', tabId: 7 },
    { retries: 0 },
  )
  assert.deepEqual(response, { ok: true, state: { mode: 'emulate' } })
  assert.equal(sent.length, 1)
})

test('a cold service worker is retried, then explained', async () => {
  sent.length = 0
  responses.push(
    { error: 'Could not establish connection. Receiving end does not exist.' },
    { error: 'Could not establish connection. Receiving end does not exist.' },
  )
  const response = await sendDeviceMessage(
    { type: 'device:apply' },
    { retries: 1 },
  )
  assert.equal(response.ok, false)
  assert.equal(response.unreachable, true)
  assert.match(response.error, /Reload AEM Jump on chrome:\/\/extensions/)
  assert.equal(sent.length, 2)
})

test('a missing extension is detected before sending', async () => {
  sent.length = 0
  const id = globalThis.chrome.runtime.id
  delete globalThis.chrome.runtime.id
  const response = await sendDeviceMessage({ type: 'device:state' })
  globalThis.chrome.runtime.id = id
  assert.equal(response.ok, false)
  assert.match(response.error, /installed extension/)
  assert.equal(sent.length, 0)
})

test('other worker errors are passed through untouched', async () => {
  sent.length = 0
  responses.push({ response: { ok: false, error: 'DevTools is open' } })
  const response = await sendDeviceMessage({ type: 'device:apply' }, { retries: 2 })
  assert.equal(response.error, 'DevTools is open')
  assert.equal(sent.length, 1)
})

test('loadCatalog reads and normalizes devices.json', async () => {
  globalThis.fetch = async (url, options) => {
    assert.match(url, /devices\.json$/)
    assert.equal(options.cache, 'no-store')
    return {
      ok: true,
      json: async () => ({
        groups: [
          {
            id: 'phones',
            label: 'Phones',
            defaults: { mobile: true, dpr: 3 },
            presets: [{ id: 'p', label: 'Phone', width: 402, height: 874 }],
          },
        ],
      }),
    }
  }
  const catalog = await loadCatalog()
  assert.equal(catalog.groups.length, 1)
  assert.equal(catalog.groups[0].presets[0].dpr, 3)
  assert.equal(catalog.groups[0].presets[0].mobile, true)
})

test('loadCatalog reports an unreadable file', async () => {
  globalThis.fetch = async () => ({ ok: false, status: 404, json: async () => ({}) })
  await assert.rejects(loadCatalog(), /Could not read devices\.json/)
})
