import assert from 'node:assert/strict'
import test from 'node:test'

const calls = []
const listeners = {}
const injected = new Set()
const reports = new Map()
const manifestFiles = ['assets/page.js-loader-test.js']
let failAllFrames = false

function record(name, payload = {}) {
  calls.push({ name, ...payload })
}

function clearCalls() {
  calls.length = 0
}

globalThis.chrome = {
  runtime: {
    id: 'test-extension',
    getManifest: () => ({ content_scripts: [{ js: manifestFiles }] }),
    onMessage: {
      addListener(fn) {
        listeners.message = fn
      },
    },
  },
  scripting: {
    executeScript: async ({ target, files }) => {
      record('executeScript', { target, files })
      // activeTab covers the top frame only; a cross-origin subframe makes the
      // all-frames call fail while the main frame is still injectable.
      if (target.allFrames && failAllFrames) {
        throw new Error('Cannot access contents of the page.')
      }
      injected.add(target.tabId)
    },
  },
  tabs: {
    create: async (props) => {
      record('tabCreate', props)
      return { id: 1 }
    },
    sendMessage: async (tabId, message) => {
      record('sendMessage', { tabId, message })
      if (!injected.has(tabId)) {
        throw new Error(
          'Could not establish connection. Receiving end does not exist.',
        )
      }
      if (message.type === 'media:collect') {
        const report = reports.get(tabId) ?? { frameId: 0, items: [] }
        setTimeout(() => {
          listeners.message(
            {
              type: 'media:report',
              frameToken: `frame-${tabId}`,
              frameUrl: 'https://example.test/',
              items: report.items,
            },
            { tab: { id: tabId }, frameId: report.frameId },
            () => {},
          )
        }, 0)
        return { ok: true, count: report.items.length }
      }
      if (message.type === 'media:highlight') return { ok: true, found: true }
      if (message.type === 'media:reveal') return { ok: true, found: false }
      return { ok: true }
    },
  },
}

const { handleMessage, registerMediaWorker } = await import('./background.js')
registerMediaWorker()

const image = {
  id: 'frame-31:0',
  kind: 'image',
  url: 'https://example.test/hero.jpg',
  fileName: 'hero.jpg',
  elementIndex: 0,
  count: 1,
  inView: true,
  natural: { width: 1280, height: 720 },
  rendered: { width: 800, height: 450 },
  flags: {},
}

test('list broadcasts to frames and returns the collected reports', async () => {
  clearCalls()
  injected.add(31)
  reports.set(31, { frameId: 0, items: [image] })

  const response = await handleMessage(
    { type: 'media:list', tabId: 31, includeBackgrounds: true },
    {},
  )

  assert.equal(response.ok, true)
  assert.equal(response.reachable, true)
  assert.equal(response.frames.length, 1)
  assert.equal(response.frames[0].frameId, 0)
  assert.equal(response.frames[0].items[0].url, image.url)

  const sent = calls.find((call) => call.name === 'sendMessage')
  assert.equal(sent.message.type, 'media:collect')
  assert.equal(sent.message.includeBackgrounds, true)
})

test('a stale tab is injected with the manifest loader and retried', async () => {
  clearCalls()
  reports.set(32, { frameId: 0, items: [image] })

  const response = await handleMessage({ type: 'media:list', tabId: 32 }, {})

  assert.equal(response.ok, true)
  assert.equal(response.reachable, true)
  assert.equal(response.frames[0].items.length, 1)

  const injectedCall = calls.find((call) => call.name === 'executeScript')
  assert.ok(injectedCall)
  assert.deepEqual(injectedCall.files, manifestFiles)
  assert.equal(injectedCall.target.tabId, 32)
  assert.equal(injectedCall.target.allFrames, true)
})

test('cross-origin frames fall back to injecting the main frame', async () => {
  clearCalls()
  failAllFrames = true
  reports.set(33, { frameId: 0, items: [image] })

  const response = await handleMessage({ type: 'media:list', tabId: 33 }, {})
  failAllFrames = false

  assert.equal(response.ok, true)
  assert.equal(response.reachable, true)

  const injectCalls = calls.filter((call) => call.name === 'executeScript')
  assert.equal(injectCalls.length, 2)
  assert.equal(injectCalls[0].target.allFrames, true)
  assert.equal(injectCalls[1].target.allFrames, false)
})

test('highlight and reveal are forwarded, reveal found:false is not an error', async () => {
  clearCalls()
  injected.add(34)

  const highlight = await handleMessage(
    { type: 'media:highlight', tabId: 34, id: 'frame-34:2', on: true, card: false },
    {},
  )
  assert.equal(highlight.ok, true)

  const reveal = await handleMessage(
    { type: 'media:reveal', tabId: 34, id: 'frame-34:2' },
    {},
  )
  assert.equal(reveal.ok, true)
  assert.equal(reveal.found, false)

  const types = calls.map((call) => call.message?.type).filter(Boolean)
  assert.deepEqual(types, ['media:highlight', 'media:reveal'])

  const highlightCall = calls.find(
    (call) => call.message?.type === 'media:highlight',
  )
  assert.equal(highlightCall.message.card, false)
})

test('highlight injects first when no scanner is attached', async () => {
  clearCalls()

  const response = await handleMessage(
    { type: 'media:highlight', tabId: 35, id: 'frame-35:1', on: false },
    {},
  )

  assert.equal(response.ok, true)
  assert.ok(calls.some((call) => call.name === 'executeScript'))
  const forwarded = calls.find((call) => call.message?.type === 'media:highlight')
  assert.equal(forwarded.message.on, false)
})

test('open creates a tab for a media URL', async () => {
  clearCalls()
  const response = await handleMessage(
    { type: 'media:open', url: 'https://example.test/hero.jpg' },
    {},
  )
  assert.equal(response.ok, true)
  const created = calls.find((call) => call.name === 'tabCreate')
  assert.equal(created.url, 'https://example.test/hero.jpg')

  await assert.rejects(handleMessage({ type: 'media:open' }, {}), /Missing URL/)
})

test('missing tab ids and unknown messages fail with a next step', async () => {
  await assert.rejects(
    handleMessage({ type: 'media:list' }, {}),
    /Open the popup on a page/,
  )
  await assert.rejects(
    handleMessage({ type: 'media:highlight' }, {}),
    /Open the popup on a page/,
  )

  const unknown = await handleMessage({ type: 'media:nope' }, {})
  assert.equal(unknown.ok, false)
})

test('a report without an open collector is ignored', async () => {
  const response = await handleMessage(
    { type: 'media:report', items: [image] },
    { tab: { id: 99 }, frameId: 0 },
  )
  assert.equal(response.ok, true)
})
