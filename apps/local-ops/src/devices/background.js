import { debuggerApi, emulationSupported, ext } from '../lib/webext.js'
import {
  buildUserAgent,
  orientedSize,
  planWindow,
  resolveMode,
} from '../lib/devices/plan.js'

const DEBUG_PROTOCOL = '1.3'
const STATE_KEY = 'ops.deviceState'

// tabId -> {
//   mode: 'emulate' | 'window'
//   preset: { id, label, width, height, dpr, mobile, platform }
//   orientation: 'portrait' | 'landscape'
//   windowId, originalBounds, originalUserAgent
// }
const states = new Map()

function log(...args) {
  console.debug('[Local Ops devices]', ...args)
}

function sessionStore() {
  return ext?.storage?.session ?? null
}

async function persist() {
  const store = sessionStore()
  if (!store) return
  const plain = {}
  for (const [tabId, state] of states) {
    plain[tabId] = state
  }
  try {
    await store.set({ [STATE_KEY]: plain })
  } catch (error) {
    log('persist failed', error)
  }
}

async function restore() {
  const store = sessionStore()
  if (!store) return
  try {
    const stored = await store.get(STATE_KEY)
    const plain = stored?.[STATE_KEY] ?? {}
    for (const [tabId, state] of Object.entries(plain)) {
      states.set(Number(tabId), state)
    }
  } catch (error) {
    log('restore failed', error)
  }
}

const ready = restore()

function sendCommand(tabId, method, params) {
  const bridge = debuggerApi()
  return new Promise((resolve, reject) => {
    if (!bridge) {
      reject(new Error('This browser does not expose the debugging protocol.'))
      return
    }
    bridge.sendCommand({ tabId }, method, params ?? {}, (result) => {
      const error = ext.runtime?.lastError
      if (error) reject(new Error(error.message))
      else resolve(result)
    })
  })
}

// Chrome's attach errors are terse; translate the common ones into an action.
function describeAttachError(message) {
  if (/another debugger/i.test(message)) {
    return 'DevTools is open for this tab. Close DevTools, then try again.'
  }
  if (/cannot attach|cannot access|chrome:\/\//i.test(message)) {
    return 'The browser does not allow resizing this page. Open a normal website tab and try again.'
  }
  if (/permission|not allowed/i.test(message)) {
    return 'The browser did not allow the debugger. Reload Local Ops, then try again.'
  }
  return message
}

function attach(tabId) {
  const bridge = debuggerApi()
  return new Promise((resolve, reject) => {
    if (!bridge) {
      reject(
        new Error(
          'This browser has no debugging protocol, so exact emulation is unavailable. Use Window mode.',
        ),
      )
      return
    }
    bridge.attach({ tabId }, DEBUG_PROTOCOL, () => {
      const error = ext.runtime?.lastError
      if (error) reject(new Error(describeAttachError(error.message)))
      else resolve()
    })
  })
}

function detach(tabId) {
  const bridge = debuggerApi()
  return new Promise((resolve) => {
    if (!bridge) {
      resolve()
      return
    }
    bridge.detach({ tabId }, () => {
      // Ignore "not attached" style errors during cleanup.
      void ext.runtime?.lastError
      resolve()
    })
  })
}

async function currentUserAgent(tabId) {
  try {
    const result = await sendCommand(tabId, 'Runtime.evaluate', {
      expression: 'navigator.userAgent',
      returnByValue: true,
    })
    return result?.result?.value ?? null
  } catch {
    return null
  }
}

async function clearEmulation(tabId, state, { ensureViewport = false } = {}) {
  try {
    // width/height/dpr 0 together disable the override; some Chrome builds
    // keep the layout size after clearDeviceMetricsOverride alone.
    await sendCommand(tabId, 'Emulation.setDeviceMetricsOverride', {
      width: 0,
      height: 0,
      deviceScaleFactor: 0,
      mobile: false,
    })
    await sendCommand(tabId, 'Emulation.clearDeviceMetricsOverride')
    await sendCommand(tabId, 'Emulation.setTouchEmulationEnabled', {
      enabled: false,
    })
    if (state?.originalUserAgent) {
      await sendCommand(tabId, 'Emulation.setUserAgentOverride', {
        userAgent: state.originalUserAgent,
      })
    }
  } catch (error) {
    log('clear emulation failed', error.message)
  }

  if (ensureViewport) await reloadIfViewportStuck(tabId, state)
  await detach(tabId)
}

// Chrome occasionally keeps the emulated layout size after the override is
// cleared. A reload is the only reliable way to restore the real viewport.
async function reloadIfViewportStuck(tabId, state) {
  if (!state?.windowId) return
  try {
    const [win, measured] = await Promise.all([
      ext.windows.get(state.windowId),
      sendCommand(tabId, 'Runtime.evaluate', {
        expression: 'window.innerWidth',
        returnByValue: true,
      }),
    ])
    const width = measured?.result?.value
    if (!win?.width || !width) return
    if (width + 100 < win.width || width > win.width + 100) {
      log('viewport stuck after reset; reloading', width, win.width)
      await sendCommand(tabId, 'Page.reload', { ignoreCache: false })
    }
  } catch (error) {
    log('viewport check failed', error.message)
  }
}

async function applyEmulation(tabId, request) {
  const { preset, orientation, applyMobileUA, reload } = request
  const size = orientedSize(preset, orientation)

  await attach(tabId)
  await sendCommand(tabId, 'Page.enable')

  const originalUserAgent = await currentUserAgent(tabId)
  const shouldTouch = Boolean(preset.mobile)
  let height = size.height
  if (!height) {
    const measured = await sendCommand(tabId, 'Runtime.evaluate', {
      expression: 'window.innerHeight',
      returnByValue: true,
    })
    height = measured?.result?.value || 800
  }

  await sendCommand(tabId, 'Emulation.setDeviceMetricsOverride', {
    width: size.width,
    height,
    deviceScaleFactor: preset.dpr ?? 1,
    mobile: Boolean(preset.mobile),
    screenOrientation: {
      type: orientation === 'landscape' ? 'landscapePrimary' : 'portraitPrimary',
      angle: orientation === 'landscape' ? 90 : 0,
    },
  })

  if (shouldTouch) {
    await sendCommand(tabId, 'Emulation.setTouchEmulationEnabled', {
      enabled: true,
      maxTouchPoints: 5,
    })
  }

  let uaApplied = false
  if (applyMobileUA) {
    const agent = buildUserAgent(preset.platform, {
      chromeVersion: navigator.userAgent.match(/Chrome\/(\d+)/)?.[1],
      mobile: preset.mobile,
    })
    if (agent) {
      await sendCommand(tabId, 'Emulation.setUserAgentOverride', {
        userAgent: agent.userAgent,
        platform: agent.platform,
        userAgentMetadata: agent.metadata,
      })
      uaApplied = true
    }
  }

  if (reload) {
    await sendCommand(tabId, 'Page.reload', { ignoreCache: false })
  }

  return {
    mode: 'emulate',
    preset,
    orientation,
    originalUserAgent: uaApplied ? originalUserAgent : null,
    uaApplied,
  }
}

/**
 * Firefox and Safari have no CDP, so the browser-chrome strip cannot be assumed
 * from a platform constant. Measure it on the target tab instead; a restricted
 * page (or a browser without `scripting`) falls back to the estimate.
 */
async function measureFrame(tabId) {
  const scripting = ext?.scripting
  if (!scripting?.executeScript) return null
  try {
    const [entry] = await scripting.executeScript({
      target: { tabId },
      func: () => ({
        outerWidth: window.outerWidth,
        innerWidth: window.innerWidth,
        outerHeight: window.outerHeight,
        innerHeight: window.innerHeight,
      }),
    })
    const measured = entry?.result
    if (!measured) return null

    const width = measured.outerWidth - measured.innerWidth
    const height = measured.outerHeight - measured.innerHeight
    // An open sidebar inflates the width difference; only trust a plausible
    // strip of browser chrome and let the platform estimate handle the rest.
    if (!Number.isFinite(width) || width < 0 || width > 40) return null
    if (!Number.isFinite(height) || height < 0 || height > 220) return null
    return { width, height }
  } catch (error) {
    log('frame measurement failed', error.message)
    return null
  }
}

async function applyWindow(previous, request) {
  const { preset, tab, tabId, orientation = 'portrait' } = request
  const oriented = { ...preset, ...orientedSize(preset, orientation) }
  const windowId = tab.windowId
  let originalBounds = previous?.originalBounds ?? null

  if (!originalBounds) {
    const win = await ext.windows.get(windowId)
    originalBounds = {
      left: win.left,
      top: win.top,
      width: win.width,
      height: win.height,
      state: win.state,
    }
  }

  // Chrome keeps its tuned constants; the other browsers measure the real
  // chrome strip once per resize.
  const frame = emulationSupported() ? null : await measureFrame(tabId)

  const plan = planWindow({
    preset: oriented,
    platform: request.platform,
    availWidth: request.availWidth,
    availHeight: request.availHeight,
    currentWidth: originalBounds.width,
    currentHeight: originalBounds.height,
    frame,
  })

  // Position the resized window roughly where the original was, keeping the
  // top-left corner on screen.
  const maxLeft = Math.max(0, (request.availWidth ?? plan.width) - plan.width)
  const maxTop = Math.max(0, (request.availHeight ?? plan.height) - plan.height)
  const left = Math.min(Math.max(originalBounds.left ?? 0, 0), maxLeft)
  const top = Math.min(Math.max(originalBounds.top ?? 0, 0), maxTop)

  try {
    await ext.windows.update(windowId, {
      state: 'normal',
      width: plan.width,
      height: plan.height,
      left,
      top,
    })
  } catch (error) {
    // Multi-monitor layouts can reject explicit bounds; let the browser place it.
    log('window bounds rejected, retrying without position', error.message)
    await ext.windows.update(windowId, {
      state: 'normal',
      width: plan.width,
      height: plan.height,
    })
  }

  return {
    mode: 'window',
    preset,
    orientation,
    windowId,
    originalBounds,
    plan,
  }
}

async function restoreWindowBounds(state) {
  if (!state?.originalBounds || !state.windowId) return
  const { left, top, width, height } = state.originalBounds
  try {
    await ext.windows.update(state.windowId, {
      state: 'normal',
      width,
      height,
      left,
      top,
    })
  } catch (error) {
    log('restore window failed', error.message)
  }
}

async function applyToTab(request) {
  const { tabId, mode, preset, orientation = 'portrait' } = request
  if (!tabId || !preset) throw new Error('Missing tab or preset.')

  const tab = await ext.tabs.get(tabId)
  const previous = states.get(tabId) ?? null

  // Switching modes (or sizes) always starts from a clean page.
  if (previous?.mode === 'window') await restoreWindowBounds(previous)
  if (previous?.mode === 'emulate') await clearEmulation(tabId, previous)

  try {
    const effective = resolveMode({
      mode,
      preset,
      platform: request.platform,
      availWidth: request.availWidth,
      availHeight: request.availHeight,
      emulate: emulationSupported(),
    })

    const next =
      effective === 'window'
        ? await applyWindow(previous, { ...request, tab })
        : await applyEmulation(tabId, request)

    const state = {
      ...next,
      tabId,
      windowId: tab.windowId,
      presetId: preset.id,
      label: preset.label,
      requestedMode: mode,
      orientation: next.orientation ?? orientation,
    }
    states.set(tabId, state)
    await persist()
    return state
  } catch (error) {
    // A failed attach (DevTools open, restricted page) leaves nothing applied.
    states.delete(tabId)
    await persist()
    throw error
  }
}

async function resetTab(tabId) {
  const state = states.get(tabId)
  if (!state) return { active: false }

  if (state.mode === 'window') await restoreWindowBounds(state)
  else await clearEmulation(tabId, state, { ensureViewport: true })

  states.delete(tabId)
  await persist()
  return { active: false }
}

function publicState(state) {
  if (!state) return null
  return {
    tabId: state.tabId,
    mode: state.mode,
    requestedMode: state.requestedMode,
    presetId: state.presetId,
    label: state.label,
    orientation: state.orientation,
    plan: state.plan ?? null,
    uaApplied: Boolean(state.uaApplied),
  }
}

export async function handleMessage(message, sender) {
  await ready

  switch (message?.type) {
    case 'device:apply': {
      const tabId = message.tabId ?? sender?.tab?.id
      const state = await applyToTab({ ...message, tabId })
      return { ok: true, state: publicState(state) }
    }
    case 'device:reset': {
      const tabId = message.tabId ?? sender?.tab?.id
      await resetTab(tabId)
      return { ok: true, state: null }
    }
    case 'device:state': {
      const tabId = message.tabId
      const state = tabId ? states.get(tabId) : null
      return { ok: true, state: publicState(state) }
    }
    case 'device:platform': {
      const info = await ext.runtime.getPlatformInfo()
      return { ok: true, os: info.os, emulation: emulationSupported() }
    }
    default:
      return { ok: false, error: `Unknown message: ${message?.type}` }
  }
}

/**
 * Called once from the background worker at module top level. Listeners must be
 * registered synchronously so a cold worker wakes up for device:* messages.
 */
export function registerDeviceWorker() {
  ext.runtime.onMessage.addListener((message, sender, sendResponse) => {
    // The media worker listens on the same channel. Only claim device:*
    // messages, or two async responders race and the first `{ok:false}` wins.
    if (!String(message?.type ?? '').startsWith('device:')) return undefined
    handleMessage(message, sender)
      .then(sendResponse)
      .catch((error) => {
        log('message failed', error)
        sendResponse({ ok: false, error: error.message })
      })
    return true
  })

  // Chromium-only: without the debugger API there is nothing to detach from.
  debuggerApi()?.onDetach.addListener((source) => {
    const tabId = source.tabId
    const state = states.get(tabId)
    if (!state || state.mode !== 'emulate') return

    // Our own detach (mode switch, reset, size change) re-attaches right away;
    // only forget the state when the target really is no longer attached.
    debuggerApi().getTargets((targets) => {
      const target = targets.find((entry) => entry.tabId === tabId)
      if (target?.attached) return
      const current = states.get(tabId)
      if (!current || current.mode !== 'emulate') return
      states.delete(tabId)
      persist()
    })
  })

  ext.tabs?.onRemoved.addListener((tabId) => {
    const state = states.get(tabId)
    if (!state) return
    if (state.mode === 'window') restoreWindowBounds(state)
    states.delete(tabId)
    persist()
  })

  ext.windows?.onRemoved.addListener((windowId) => {
    for (const [tabId, state] of states) {
      if (state.windowId === windowId) {
        states.delete(tabId)
        persist()
      }
    }
  })
}
