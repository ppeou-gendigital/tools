import assert from 'node:assert/strict'
import test from 'node:test'

const calls = []
const listeners = {}
let mockInnerWidth = 1200
let mockAttachError = null
let failCollectOnce = false

function record(name, payload) {
  calls.push({ name, ...payload })
}

globalThis.chrome = {
  runtime: {
    lastError: null,
    id: 'test-extension',
    onMessage: {
      addListener(fn) {
        listeners.message = fn
      },
    },
    getPlatformInfo: async () => ({ os: 'mac' }),
    getManifest: () => ({
      content_scripts: [{ js: ['assets/page.js-loader-test.js'] }],
    }),
  },
  debugger: {
    attach(target, version, callback) {
      record('attach', { target, version })
      if (mockAttachError) {
        chrome.runtime.lastError = { message: mockAttachError }
        callback()
        chrome.runtime.lastError = null
        return
      }
      callback()
    },
    detach(target, callback) {
      record('detach', { target })
      callback()
    },
    sendCommand(target, method, params, callback) {
      record('command', { target, method, params })
      if (method === 'Runtime.evaluate') {
        callback({
          result: {
            value: String(params.expression).includes('innerHeight')
              ? 900
              : String(params.expression).includes('innerWidth')
                ? mockInnerWidth
                : 'Mozilla/5.0 original',
          },
        })
        return
      }
      callback({})
    },
    onDetach: {
      addListener(fn) {
        listeners.detach = fn
      },
    },
    getTargets(callback) {
      callback([{ tabId: 7, attached: true }])
    },
  },
  tabs: {
    get: async (tabId) => ({ id: tabId, windowId: 3 }),
    create: async (info) => {
      record('tabCreate', { info })
      return { id: 99 }
    },
    sendMessage(tabId, message, callback) {
      record('tabMessage', { tabId, message })
      if (message.type === 'media:collect' && failCollectOnce) {
        failCollectOnce = false
        chrome.runtime.lastError = {
          message: 'Could not establish connection. Receiving end does not exist.',
        }
        callback?.()
        chrome.runtime.lastError = null
        return
      }
      if (message.type === 'media:collect') {
        const report = (frameId, frameUrl, items) =>
          listeners.message(
            {
              type: 'media:report',
              frameToken: `f${frameId}`,
              frameUrl,
              items,
            },
            { tab: { id: tabId }, frameId },
            () => {},
          )
        report(0, 'https://example.com/', [
          { id: 'f0:0', kind: 'image', url: 'https://example.com/a.png' },
        ])
        report(3, 'https://example.com/frame', [
          { id: 'f3:0', kind: 'video', url: 'https://example.com/b.mp4' },
        ])
        callback?.({ ok: true, count: 1 })
        return
      }
      if (message.type === 'media:reveal') {
        callback?.({ ok: true, found: message.id === 'f0:0' })
        return
      }
      if (message.type === 'media:highlight') {
        callback?.({ ok: true, found: true })
        return
      }
      callback?.({})
    },
    onRemoved: {
      addListener(fn) {
        listeners.tabRemoved = fn
      },
    },
  },
  scripting: {
    executeScript: async (options) => {
      record('executeScript', options)
      return []
    },
  },
  windows: {
    get: async () => ({ left: 40, top: 60, width: 1400, height: 900 }),
    update: async (windowId, info) => {
      record('windowUpdate', { windowId, info })
      return { id: windowId }
    },
    onRemoved: {
      addListener(fn) {
        listeners.windowRemoved = fn
      },
    },
  },
  storage: {
    session: {
      get: async () => ({}),
      set: async () => {},
    },
  },
}

const { handleMessage } = await import('./index.js')

const phone = {
  id: 'iphone-17',
  label: 'iPhone 17',
  width: 402,
  height: 874,
  dpr: 3,
  mobile: true,
  platform: 'ios',
}

const laptop = {
  id: 'macbook-air-13',
  label: 'MacBook Air 13',
  width: 1470,
  height: 956,
  dpr: 2,
  mobile: false,
  platform: 'mac',
}

function clearCalls() {
  calls.length = 0
}

test('emulate applies exact device metrics and can reset', async () => {
  clearCalls()
  const response = await handleMessage(
    {
      type: 'device:apply',
      tabId: 7,
      preset: phone,
      mode: 'emulate',
      orientation: 'portrait',
      platform: 'mac',
      availWidth: 1440,
      availHeight: 900,
    },
    {},
  )

  assert.equal(response.ok, true)
  assert.equal(response.state.mode, 'emulate')
  assert.equal(response.state.presetId, 'iphone-17')
  assert.equal(response.state.orientation, 'portrait')

  const metrics = calls.find(
    (call) => call.method === 'Emulation.setDeviceMetricsOverride',
  )
  assert.equal(metrics.params.width, 402)
  assert.equal(metrics.params.height, 874)
  assert.equal(metrics.params.deviceScaleFactor, 3)
  assert.equal(metrics.params.mobile, true)
  assert.equal(metrics.params.screenOrientation.type, 'portraitPrimary')

  const touch = calls.find(
    (call) => call.method === 'Emulation.setTouchEmulationEnabled',
  )
  assert.equal(touch.params.enabled, true)
  assert.equal(touch.params.maxTouchPoints, 5)

  clearCalls()
  const reset = await handleMessage({ type: 'device:reset', tabId: 7 }, {})
  assert.equal(reset.state, null)
  assert.ok(
    calls.some((call) => call.method === 'Emulation.clearDeviceMetricsOverride'),
  )
  const touchOff = calls.find(
    (call) => call.method === 'Emulation.setTouchEmulationEnabled',
  )
  assert.equal(touchOff.params.enabled, false)
  assert.ok(calls.some((call) => call.name === 'detach'))
})

test('emulate in landscape swaps dimensions', async () => {
  clearCalls()
  await handleMessage(
    {
      type: 'device:apply',
      tabId: 8,
      preset: phone,
      mode: 'emulate',
      orientation: 'landscape',
      platform: 'mac',
      availWidth: 1440,
      availHeight: 900,
    },
    {},
  )
  const metrics = calls.find(
    (call) => call.method === 'Emulation.setDeviceMetricsOverride',
  )
  assert.equal(metrics.params.width, 874)
  assert.equal(metrics.params.height, 402)
  assert.equal(metrics.params.screenOrientation.type, 'landscapePrimary')
})

test('auto mode emulates phones and resizes the window for laptops', async () => {
  clearCalls()
  const phoneResponse = await handleMessage(
    {
      type: 'device:apply',
      tabId: 9,
      preset: phone,
      mode: 'auto',
      platform: 'mac',
      availWidth: 1440,
      availHeight: 900,
    },
    {},
  )
  assert.equal(phoneResponse.state.mode, 'emulate')

  clearCalls()
  const laptopResponse = await handleMessage(
    {
      type: 'device:apply',
      tabId: 10,
      preset: laptop,
      mode: 'auto',
      platform: 'mac',
      availWidth: 2560,
      availHeight: 1440,
    },
    {},
  )
  assert.equal(laptopResponse.state.mode, 'window')
  const update = calls.find((call) => call.name === 'windowUpdate')
  assert.equal(update.windowId, 3)
  assert.equal(update.info.width, 1472)
  assert.equal(update.info.height, 1052)

  clearCalls()
  await handleMessage({ type: 'device:reset', tabId: 10 }, {})
  const restore = calls.find((call) => call.name === 'windowUpdate')
  assert.equal(restore.info.width, 1400)
  assert.equal(restore.info.height, 900)
})

test('presets without a height keep the current viewport height', async () => {
  clearCalls()
  await handleMessage(
    {
      type: 'device:apply',
      tabId: 12,
      preset: { ...phone, id: 'auto-height', height: null },
      mode: 'emulate',
      platform: 'mac',
      availWidth: 1440,
      availHeight: 900,
    },
    {},
  )
  const metrics = calls.find(
    (call) => call.method === 'Emulation.setDeviceMetricsOverride',
  )
  assert.equal(metrics.params.height, 900)
})

test('reset reloads the page when Chrome keeps the emulated width', async () => {
  clearCalls()
  mockInnerWidth = 402
  await handleMessage(
    {
      type: 'device:apply',
      tabId: 13,
      preset: phone,
      mode: 'emulate',
      platform: 'mac',
      availWidth: 1440,
      availHeight: 900,
    },
    {},
  )
  await handleMessage({ type: 'device:reset', tabId: 13 }, {})
  assert.ok(calls.some((call) => call.method === 'Page.reload'))
  mockInnerWidth = 1200
})

test('attach failures are translated into next steps', async () => {
  mockAttachError =
    'Another debugger is already attached to the tab with id: 7.'
  await assert.rejects(
    handleMessage(
      {
        type: 'device:apply',
        tabId: 7,
        preset: phone,
        mode: 'emulate',
        platform: 'mac',
        availWidth: 1440,
        availHeight: 900,
      },
      {},
    ),
    /DevTools is open/,
  )

  mockAttachError = 'Cannot attach to this target.'
  await assert.rejects(
    handleMessage(
      {
        type: 'device:apply',
        tabId: 7,
        preset: phone,
        mode: 'emulate',
        platform: 'mac',
        availWidth: 1440,
        availHeight: 900,
      },
      {},
    ),
    /does not allow resizing this page/,
  )

  mockAttachError = null
})

test('unknown messages and missing presets fail cleanly', async () => {
  const unknown = await handleMessage({ type: 'device:nope' }, {})
  assert.equal(unknown.ok, false)

  await assert.rejects(
    handleMessage({ type: 'device:apply', tabId: 11 }, {}),
    /Missing tab or preset/,
  )
})

test('state lookup returns the active preset', async () => {
  const response = await handleMessage({ type: 'device:state', tabId: 9 }, {})
  assert.equal(response.ok, true)
  assert.equal(response.state.presetId, 'iphone-17')
})

test('media list gathers reports from every frame', async () => {
  const response = await handleMessage({ type: 'media:list', tabId: 21 }, {})
  assert.equal(response.ok, true)
  assert.equal(response.reachable, true)
  assert.equal(response.frames.length, 2)

  const byFrame = new Map(response.frames.map((frame) => [frame.frameId, frame]))
  assert.equal(byFrame.get(0).items[0].id, 'f0:0')
  assert.equal(byFrame.get(3).items[0].kind, 'video')
  assert.equal(byFrame.get(3).frameUrl, 'https://example.com/frame')
})

test('media reveal and open route through the worker', async () => {
  clearCalls()

  const reveal = await handleMessage(
    { type: 'media:reveal', tabId: 21, id: 'f0:0' },
    {},
  )
  assert.equal(reveal.ok, true)
  assert.equal(reveal.found, true)

  const missing = await handleMessage(
    { type: 'media:reveal', tabId: 21, id: 'nope' },
    {},
  )
  assert.equal(missing.found, false)

  const open = await handleMessage(
    { type: 'media:open', url: 'https://example.com/a.png' },
    {},
  )
  assert.equal(open.ok, true)
  assert.ok(calls.some((call) => call.name === 'tabCreate'))
})

test('media list without a tab fails cleanly', async () => {
  await assert.rejects(
    handleMessage({ type: 'media:list' }, {}),
    /Open the panel/,
  )
})

test('media highlight is forwarded to the page', async () => {
  clearCalls()
  const response = await handleMessage(
    { type: 'media:highlight', tabId: 21, id: 'f0:0', on: true },
    {},
  )
  assert.equal(response.ok, true)
  const forwarded = calls.find(
    (call) =>
      call.name === 'tabMessage' && call.message.type === 'media:highlight',
  )
  assert.equal(forwarded.message.id, 'f0:0')
  assert.equal(forwarded.message.on, true)
})

test('media list injects the content script into a stale tab', async () => {
  clearCalls()
  failCollectOnce = true

  const response = await handleMessage({ type: 'media:list', tabId: 55 }, {})
  assert.equal(response.ok, true)
  assert.equal(response.reachable, true)
  assert.ok(calls.some((call) => call.name === 'executeScript'))
  assert.equal(response.frames.length, 2)
})
