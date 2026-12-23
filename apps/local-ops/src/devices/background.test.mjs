import assert from 'node:assert/strict'
import test from 'node:test'

const calls = []
const listeners = {}
let mockInnerWidth = 1200
let mockAttachError = null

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
    onRemoved: {
      addListener(fn) {
        listeners.tabRemoved = fn
      },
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

const { handleMessage } = await import('./background.js')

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
