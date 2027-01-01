import { ext } from '../lib/webext.js'

// The popup asks every frame for its media; frames answer with a separate
// report because tabs.sendMessage only returns the first frame's response.
const QUIET_MS = 150
const TIMEOUT_MS = 900

const collectors = new Map()

function log(...args) {
  console.debug('[Local Ops media]', ...args)
}

function sendTabMessage(tabId, message) {
  return ext.tabs.sendMessage(tabId, message)
}

// Unlike AEM Jump, Local Ops declares its content script for the local server
// hosts only: it is a path carrier, not a host grant. Every real page is served
// on demand from the manifest loader below, under the click's activeTab grant.
function contentLoader() {
  return ext.runtime?.getManifest?.()?.content_scripts?.[0]?.js ?? []
}

async function inject(tabId, allFrames) {
  const files = contentLoader()
  if (!ext.scripting?.executeScript) {
    return {
      ok: false,
      error: 'This browser cannot inject the media scanner.',
    }
  }
  if (files.length === 0) {
    return {
      ok: false,
      error: 'The media scanner is missing from the build. Rebuild the extension.',
    }
  }
  try {
    await ext.scripting.executeScript({
      target: { tabId, allFrames },
      files,
    })
    return { ok: true }
  } catch (error) {
    return { ok: false, error: error?.message ?? String(error) }
  }
}

// activeTab covers the top frame's origin, so subframes on other origins are
// not permitted. Try every frame first, then settle for the main frame instead
// of losing the whole scan.
async function injectContentScript(tabId) {
  const all = await inject(tabId, true)
  if (all.ok) return all
  const main = await inject(tabId, false)
  if (main.ok) return main
  return { ok: false, error: main.error || all.error }
}

// executeScript resolves when the loader runs, but the loader imports its
// chunk asynchronously. Ping until the scanner answers before sending work.
const PING_ATTEMPTS = 6
const PING_MS = 60

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function ping(tabId) {
  try {
    await sendTabMessage(tabId, { type: 'media:ping' })
    return true
  } catch {
    return false
  }
}

async function ensureContent(tabId) {
  if (await ping(tabId)) return { ok: true }
  const injected = await injectContentScript(tabId)
  if (!injected.ok) return injected
  for (let attempt = 0; attempt < PING_ATTEMPTS; attempt += 1) {
    await sleep(PING_MS)
    if (await ping(tabId)) return { ok: true }
  }
  return {
    ok: false,
    error: 'The media scanner did not start on this page.',
  }
}

async function sendWithContent(tabId, message) {
  try {
    return { ok: true, response: await sendTabMessage(tabId, message) }
  } catch (error) {
    const ready = await ensureContent(tabId)
    if (!ready.ok) {
      return { ok: false, error: ready.error || error?.message }
    }
    try {
      return { ok: true, response: await sendTabMessage(tabId, message) }
    } catch (retryError) {
      return { ok: false, error: retryError?.message ?? String(retryError) }
    }
  }
}

/**
 * Broadcasts a crawl request to every frame in the tab and gathers the
 * per-frame reports. Resolves once reporting goes quiet, with a hard cap for
 * pages whose frames never answer.
 */
function collectMedia(tabId, { includeBackgrounds = true } = {}) {
  return new Promise((resolve) => {
    const previous = collectors.get(tabId)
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
      if (collectors.get(tabId) === collector) collectors.delete(tabId)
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
      if (settled) return
      clearTimeout(quietTimer)
      quietTimer = setTimeout(finish, QUIET_MS)
    }

    const collector = {
      add(frameId, payload) {
        frames.set(frameId, payload)
        bump()
      },
      finish,
    }

    const request = () =>
      sendTabMessage(tabId, {
        type: 'media:collect',
        includeBackgrounds: includeBackgrounds !== false,
      })

    collectors.set(tabId, collector)
    maxTimer = setTimeout(finish, TIMEOUT_MS)

    request().then(
      () => {
        reachable = true
        bump()
      },
      // No scanner in any frame: inject the manifest's own loader, wait for it
      // to answer, then ask again. On restricted pages, or with file access
      // off, this fails and we surface the browser's own message.
      (error) => {
        ensureContent(tabId).then((ready) => {
          if (!ready.ok) {
            failure = ready.error || error?.message || 'The page did not answer.'
            finish()
            return
          }
          request().then(
            () => {
              reachable = true
              bump()
            },
            (retryError) => {
              failure = retryError?.message ?? String(retryError)
              finish()
            },
          )
        })
      },
    )
  })
}

export async function handleMessage(message, sender) {
  switch (message?.type) {
    case 'media:list': {
      const tabId = message.tabId
      if (!tabId) throw new Error('Open the popup on a page to list media.')
      const result = await collectMedia(tabId, {
        includeBackgrounds: message.includeBackgrounds !== false,
      })
      return { ok: true, ...result }
    }
    case 'media:report': {
      const tabId = sender?.tab?.id
      const collector = tabId != null ? collectors.get(tabId) : null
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
      if (!tabId) throw new Error('Open the popup on a page to reveal media.')
      const result = await sendWithContent(tabId, {
        type: 'media:reveal',
        id: message.id,
      })
      if (!result.ok) {
        return { ok: false, error: 'The page did not accept the reveal request.' }
      }
      // Only the first frame answers, so found:false is not an error.
      return { ok: true, found: Boolean(result.response?.found) }
    }
    case 'media:highlight': {
      const tabId = message.tabId
      if (!tabId) throw new Error('Open the popup on a page to highlight media.')
      const result = await sendWithContent(tabId, {
        type: 'media:highlight',
        id: message.id ?? null,
        on: message.on !== false,
        card: message.card !== false,
      })
      if (!result.ok) {
        return {
          ok: false,
          error: 'The page did not accept the highlight request.',
        }
      }
      return { ok: true }
    }
    case 'media:open': {
      if (!message.url) throw new Error('Missing URL.')
      await ext.tabs.create({ url: message.url })
      return { ok: true }
    }
    default:
      return { ok: false, error: `Unknown message: ${message?.type}` }
  }
}

/**
 * Called once from the background worker at module top level. Listeners must be
 * registered synchronously so a cold worker wakes up for media:* messages.
 */
export function registerMediaWorker() {
  ext.runtime.onMessage.addListener((message, sender, sendResponse) => {
    // The device worker listens on the same channel; claim media:* only.
    if (!String(message?.type ?? '').startsWith('media:')) return undefined
    handleMessage(message, sender)
      .then(sendResponse)
      .catch((error) => {
        log('message failed', error)
        sendResponse({ ok: false, error: error.message })
      })
    return true
  })
}
