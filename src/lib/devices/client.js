import { normalizeCatalog } from './schema.js'

const UNREACHABLE =
  /Receiving end does not exist|Could not establish connection|message port closed/i

export function devicesAvailable() {
  return typeof chrome !== 'undefined' && Boolean(chrome.runtime?.id)
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function sendOnce(message) {
  return new Promise((resolve) => {
    try {
      chrome.runtime.sendMessage(message, (response) => {
        const error = chrome.runtime.lastError
        if (error) {
          resolve({
            ok: false,
            error: error.message,
            unreachable: UNREACHABLE.test(error.message),
          })
          return
        }
        resolve(
          response ?? {
            ok: false,
            error: 'The device service worker did not answer.',
          },
        )
      })
    } catch (error) {
      resolve({
        ok: false,
        error: error.message,
        unreachable: UNREACHABLE.test(error.message),
      })
    }
  })
}

/**
 * The MV3 service worker starts lazily; a message sent right after an
 * extension reload can land before it registers its listener. Retry briefly,
 * then return instructions instead of the raw Chrome error.
 */
export async function sendDeviceMessage(message, { retries = 2 } = {}) {
  if (!devicesAvailable()) {
    return {
      ok: false,
      error:
        'Device testing needs the installed extension. Load the built popup from chrome://extensions.',
    }
  }

  let response = null
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    response = await sendOnce(message)
    if (!response.unreachable) return response
    if (attempt < retries) await sleep(150 * (attempt + 1))
  }

  return {
    ok: false,
    unreachable: true,
    error:
      'The device service worker is not running. Reload AEM Jump on chrome://extensions, then open the popup again.',
  }
}

export async function loadCatalog() {
  const url =
    typeof chrome !== 'undefined' && chrome.runtime?.getURL
      ? chrome.runtime.getURL('devices.json')
      : '/devices.json'

  const response = await fetch(url, { cache: 'no-store' })
  if (!response.ok) {
    throw new Error(`Could not read devices.json (${response.status}).`)
  }

  const raw = await response.json()
  const catalog = normalizeCatalog(raw)
  if (catalog.groups.length === 0) {
    throw new Error(catalog.errors[0] ?? 'devices.json has no usable groups.')
  }
  return catalog
}
