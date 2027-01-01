import {
  buildUserAgent,
  orientedSize,
  planWindow,
  resolveMode,
} from '../lib/devices/plan.js'

const DEBUG_PROTOCOL = '1.3'
const STATE_KEY = 'aemJump.deviceState'

// The panel asks every frame for its media; frames answer with a separate
// message because tabs.sendMessage only returns the first frame's response.
const MEDIA_QUIET_MS = 150
const MEDIA_TIMEOUT_MS = 900

const mediaCollectors = new Map()

// tabId -> {
//   mode: 'emulate' | 'window'
//   preset: { id, label, width, height, dpr, mobile, platform }
//   orientation: 'portrait' | 'landscape'
//   windowId, originalBounds, originalUserAgent
// }
const states = new Map()

function log(...args) {
  console.debug('[AEM Jump devices]', ...args)
}

async function persist() {
  const plain = {}
  for (const [tabId, state] of states) {
    plain[tabId] = state
  }
  try {
    await chrome.storage.session.set({ [STATE_KEY]: plain })
  } catch (error) {
    log('persist failed', error)
  }
}

async function restore() {
  try {
    const stored = await chrome.storage.session.get(STATE_KEY)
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
  return new Promise((resolve, reject) => {
    chrome.debugger.sendCommand({ tabId }, method, params ?? {}, (result) => {
      const error = chrome.runtime.lastError
      if (error) reject(new Error(error.message))
      else resolve(result)
    })
  })
}

function sendTabMessage(tabId, message) {
  return new Promise((resolve, reject) => {
    chrome.tabs.sendMessage(tabId, message, (response) => {
      const error = chrome.runtime.lastError
      if (error) reject(new Error(error.message))
      else resolve(response)
    })
  })
}

// A tab opened before the extension was installed/reloaded has no content
// script. Injecting the manifest's loader on demand makes the popup work
// without asking the user to refresh.
async function injectContentScript(tabId) {
  if (!chrome.scripting?.executeScript) return false
  const files = chrome.runtime.getManifest()?.content_scripts?.[0]?.js ?? []
  if (files.length === 0) return false
  try {
    await chrome.scripting.executeScript({
      target: { tabId, allFrames: true },
      files,
    })
    return true
  } catch (error) {
    log('content script injection failed', error.message)
    return false
  }
}

/**
 * Broadcasts a crawl request to every frame in the tab and gathers the
 * per-frame reports. Resolves once reporting goes quiet, with a hard cap for
 * pages whose frames never answer.
 */
function collectMedia(tabId, { includeBackgrounds = true } = {}) {
  return new Promise((resolve) => {
    const previous = mediaCollectors.get(tabId)
    if (previous) previous.finish()

    const frames = new Map()
    let reachable = false
    let failure = ''
    let settled = false
    let quietTimer = 0
    let maxTimer = 0

    const finish = () => {
      if (settled) return
      settled = true
      clearTimeout(quietTimer)
      clearTimeout(maxTimer)
      if (mediaCollectors.get(tabId) === collector) mediaCollectors.delete(tabId)
      resolve({
        reachable,
        error: failure,
        frames: [...frames.entries()]
          .sort(([left], [right]) => left - right)
          .map(([frameId, frame]) => ({
            frameId,
            ...frame,
          })),
      })
    }

    const bump = () => {
      clearTimeout(quietTimer)
      quietTimer = setTimeout(finish, MEDIA_QUIET_MS)
    }

    const collector = {
      add(frameId, payload) {
        frames.set(frameId, payload)
        bump()
      },
      finish,
    }

    mediaCollectors.set(tabId, collector)
    maxTimer = setTimeout(finish, MEDIA_TIMEOUT_MS)

    sendTabMessage(tabId, {
      type: 'media:collect',
      includeBackgrounds: includeBackgrounds !== false,
    }).then(
      () => {
        reachable = true
        bump()
      },
      // No content script in any frame: inject it, then ask again. On
      // restricted pages or with file access off this fails and we surface
      // Chrome's own message.
      (error) => {
        injectContentScript(tabId).then((injected) => {
          if (!injected) {
            failure = error.message
            finish()
            return
          }
          sendTabMessage(tabId, {
            type: 'media:collect',
            includeBackgrounds: includeBackgrounds !== false,
          }).then(
            () => {
              reachable = true
              bump()
            },
            (retryError) => {
              failure = retryError.message
              finish()
            },
          )
        })
      },
    )
  })
}

// Chrome's attach errors are terse; translate the common ones into an action.
function describeAttachError(message) {
  if (/another debugger/i.test(message)) {
    return 'DevTools is open for this tab. Close DevTools, then try again.'
  }
  if (/cannot attach|cannot access|chrome:\/\//i.test(message)) {
    return 'Chrome does not allow resizing this page. Open a normal website tab and try again.'
  }
  if (/permission|not allowed/i.test(message)) {
    return 'Chrome did not allow the debugger. Reload AEM Jump on chrome://extensions, then try again.'
  }
  return message
}

function attach(tabId) {
  return new Promise((resolve, reject) => {
    if (!chrome.debugger) {
      reject(
        new Error(
          'This build is missing the debugger permission. Reload AEM Jump on chrome://extensions, then try again.',
        ),
      )
      return
    }
    chrome.debugger.attach({ tabId }, DEBUG_PROTOCOL, () => {
      const error = chrome.runtime.lastError
      if (error) reject(new Error(describeAttachError(error.message)))
      else resolve()
    })
  })
}

function detach(tabId) {
  return new Promise((resolve) => {
    chrome.debugger.detach({ tabId }, () => {
      // Ignore "not attached" style errors during cleanup.
      void chrome.runtime.lastError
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
      chrome.windows.get(state.windowId),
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

async function applyWindow(previous, request) {
  const { preset, tab, orientation = 'portrait' } = request
  const oriented = { ...preset, ...orientedSize(preset, orientation) }
  const windowId = tab.windowId
  let originalBounds = previous?.originalBounds ?? null

  if (!originalBounds) {
    const win = await chrome.windows.get(windowId)
    originalBounds = {
      left: win.left,
      top: win.top,
      width: win.width,
      height: win.height,
      state: win.state,
    }
  }

  const plan = planWindow({
    preset: oriented,
    platform: request.platform,
    availWidth: request.availWidth,
    availHeight: request.availHeight,
    currentWidth: originalBounds.width,
    currentHeight: originalBounds.height,
  })

  // Position the resized window roughly where the original was, keeping the
  // top-left corner on screen.
  const maxLeft = Math.max(0, (request.availWidth ?? plan.width) - plan.width)
  const maxTop = Math.max(0, (request.availHeight ?? plan.height) - plan.height)
  const left = Math.min(Math.max(originalBounds.left ?? 0, 0), maxLeft)
  const top = Math.min(Math.max(originalBounds.top ?? 0, 0), maxTop)

  try {
    await chrome.windows.update(windowId, {
      state: 'normal',
      width: plan.width,
      height: plan.height,
      left,
      top,
    })
  } catch (error) {
    // Multi-monitor layouts can reject explicit bounds; let Chrome place it.
    log('window bounds rejected, retrying without position', error.message)
    await chrome.windows.update(windowId, {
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

async function applyToTab(request) {
  const { tabId, mode, preset, orientation = 'portrait' } = request
  if (!tabId || !preset) throw new Error('Missing tab or preset.')

  const tab = await chrome.tabs.get(tabId)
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

async function restoreWindowBounds(state) {
  if (!state?.originalBounds || !state.windowId) return
  const { left, top, width, height } = state.originalBounds
  try {
    await chrome.windows.update(state.windowId, {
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

async function resetTab(tabId) {
  const state = states.get(tabId)
  if (!state) return { active: false }

  if (state.mode === 'window') await restoreWindowBounds(state)
  else await clearEmulation(tabId, state, { ensureViewport: true })

  states.delete(tabId)
  await persist()
  return { active: false }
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
      const info = await chrome.runtime.getPlatformInfo()
      return { ok: true, os: info.os }
    }
    case 'media:list': {
      const tabId = message.tabId
      if (!tabId) throw new Error('Open the panel on a page to list media.')
      const result = await collectMedia(tabId, {
        includeBackgrounds: message.includeBackgrounds !== false,
      })
      return { ok: true, ...result }
    }
    case 'media:report': {
      const tabId = sender?.tab?.id
      const collector = tabId != null ? mediaCollectors.get(tabId) : null
      if (collector) {
        collector.add(sender.frameId ?? 0, {
          frameToken: message.frameToken ?? '',
          frameUrl: message.frameUrl ?? '',
          items: Array.isArray(message.items) ? message.items : [],
        })
      }
      return { ok: true }
    }
    case 'media:reveal': {
      const tabId = message.tabId
      if (!tabId) throw new Error('Open the panel on a page to reveal media.')
      try {
        const response = await sendTabMessage(tabId, {
          type: 'media:reveal',
          id: message.id,
        })
        return { ok: true, found: Boolean(response?.found) }
      } catch {
        return { ok: false, error: 'The page did not accept the reveal request.' }
      }
    }
    case 'media:highlight': {
      const tabId = message.tabId
      if (!tabId) throw new Error('Open the popup on a page to highlight media.')
      try {
        await sendTabMessage(tabId, {
          type: 'media:highlight',
          id: message.id ?? null,
          on: message.on !== false,
        })
        return { ok: true }
      } catch {
        return {
          ok: false,
          error: 'The page did not accept the highlight request.',
        }
      }
    }
    case 'media:open': {
      if (!message.url) throw new Error('Missing URL.')
      await chrome.tabs.create({ url: message.url })
      return { ok: true }
    }
    default:
      return { ok: false, error: `Unknown message: ${message?.type}` }
  }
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

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  handleMessage(message, sender)
    .then(sendResponse)
    .catch((error) => {
      log('message failed', error)
      sendResponse({ ok: false, error: error.message })
    })
  return true
})

chrome.debugger.onDetach.addListener((source) => {
  const tabId = source.tabId
  const state = states.get(tabId)
  if (!state || state.mode !== 'emulate') return

  // Our own detach (mode switch, reset, size change) re-attaches right away;
  // only forget the state when the target really is no longer attached.
  chrome.debugger.getTargets((targets) => {
    const target = targets.find((entry) => entry.tabId === tabId)
    if (target?.attached) return
    const current = states.get(tabId)
    if (!current || current.mode !== 'emulate') return
    states.delete(tabId)
    persist()
  })
})

chrome.tabs.onRemoved.addListener((tabId) => {
  const state = states.get(tabId)
  if (!state) return
  if (state.mode === 'window') restoreWindowBounds(state)
  states.delete(tabId)
  persist()
})

chrome.windows.onRemoved.addListener((windowId) => {
  for (const [tabId, state] of states) {
    if (state.windowId === windowId) {
      states.delete(tabId)
      persist()
    }
  }
})
