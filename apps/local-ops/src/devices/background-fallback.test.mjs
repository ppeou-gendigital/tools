import assert from 'node:assert/strict'
import test from 'node:test'

// A Firefox- or Safari-shaped runtime: no `chrome.debugger`, but `scripting` is
// there so Window mode can measure the real browser chrome.
const calls = []
let measured = { outerWidth: 1202, innerWidth: 1200, outerHeight: 1090, innerHeight: 1000 }

function record(name, payload) {
  calls.push({ name, ...payload })
}

globalThis.chrome = {
  runtime: {
    lastError: null,
    id: 'test-extension',
    onMessage: { addListener() {} },
    getPlatformInfo: async () => ({ os: 'mac' }),
  },
  tabs: {
    get: async (tabId) => ({ id: tabId, windowId: 3 }),
    onRemoved: { addListener() {} },
  },
  windows: {
    get: async () => ({ left: 40, top: 60, width: 1400, height: 900 }),
    update: async (windowId, info) => {
      record('windowUpdate', { windowId, info })
      return { id: windowId }
    },
    onRemoved: { addListener() {} },
  },
  storage: {
    session: {
      get: async () => ({}),
      set: async () => {},
    },
  },
  scripting: {
    async executeScript({ target }) {
      record('executeScript', { tabId: target.tabId })
      return [{ result: measured }]
    },
  },
}

const { handleMessage } = await import('./background.js')

const laptop = {
  id: 'macbook-air-13',
  label: 'MacBook Air 13',
  width: 1470,
  height: 956,
  dpr: 2,
  mobile: false,
  platform: 'mac',
}

test('an explicit emulate falls back to a real window resize', async () => {
  calls.length = 0
  const response = await handleMessage(
    {
      type: 'device:apply',
      tabId: 7,
      preset: laptop,
      mode: 'emulate',
      platform: 'mac',
      availWidth: 2560,
      availHeight: 1440,
    },
    {},
  )

  assert.equal(response.ok, true)
  assert.equal(response.state.mode, 'window')
  assert.equal(
    calls.some((call) => call.name === 'windowUpdate'),
    true,
  )
  assert.equal(
    calls.some((call) => call.name === 'executeScript'),
    true,
  )
})

test('auto mode never reports emulation without the debugging protocol', async () => {
  const response = await handleMessage(
    {
      type: 'device:apply',
      tabId: 8,
      preset: { ...laptop, mobile: true, width: 402, height: 874 },
      mode: 'auto',
      platform: 'mac',
      availWidth: 2560,
      availHeight: 1440,
    },
    {},
  )
  assert.equal(response.state.mode, 'window')
})

test('the measured chrome strip sizes the window instead of the estimate', async () => {
  calls.length = 0
  measured = { outerWidth: 1202, innerWidth: 1200, outerHeight: 1090, innerHeight: 1000 }
  await handleMessage(
    {
      type: 'device:apply',
      tabId: 9,
      preset: laptop,
      mode: 'window',
      platform: 'mac',
      availWidth: 2560,
      availHeight: 1440,
    },
    {},
  )
  const update = calls.find((call) => call.name === 'windowUpdate')
  assert.equal(update.info.width, 1470 + 2)
  assert.equal(update.info.height, 956 + 90)
})

test('an implausible measurement falls back to the platform estimate', async () => {
  calls.length = 0
  // A sidebar would inflate the width difference far past real browser chrome.
  measured = {
    outerWidth: 1450,
    innerWidth: 1200,
    outerHeight: 1090,
    innerHeight: 1000,
  }
  await handleMessage(
    {
      type: 'device:apply',
      tabId: 10,
      preset: laptop,
      mode: 'window',
      platform: 'mac',
      availWidth: 2560,
      availHeight: 1440,
    },
    {},
  )
  const update = calls.find((call) => call.name === 'windowUpdate')
  assert.equal(update.info.width, 1470 + 2)
})

test('a blocked executeScript still resizes the window', async () => {
  calls.length = 0
  globalThis.chrome.scripting.executeScript = async () => {
    throw new Error('Missing host permission')
  }
  const response = await handleMessage(
    {
      type: 'device:apply',
      tabId: 11,
      preset: laptop,
      mode: 'window',
      platform: 'mac',
      availWidth: 2560,
      availHeight: 1440,
    },
    {},
  )
  assert.equal(response.ok, true)
  assert.equal(response.state.mode, 'window')
  assert.ok(calls.some((call) => call.name === 'windowUpdate'))
})
