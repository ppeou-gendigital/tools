import { extensionAvailable } from '../extension.js'
import { ext } from '../webext.js'
import { normalizeCatalog } from './schema.js'

const UNREACHABLE =
  /Receiving end does not exist|Could not establish connection|message port closed/i

export function devicesAvailable() {
  return extensionAvailable()
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function sendOnce(message) {
  try {
    const response = await ext.runtime.sendMessage(message)
    return (
      response ?? {
        ok: false,
        error: 'The device background worker did not answer.',
      }
    )
  } catch (error) {
    const text = error?.message ?? String(error)
    return {
      ok: false,
      error: text,
      unreachable: UNREACHABLE.test(text),
    }
  }
}

/**
 * The background worker starts lazily in every browser; a message sent right
 * after an extension reload can land before it registers its listener. Retry
 * briefly, then return instructions instead of the raw browser error.
 */
export async function sendDeviceMessage(message, { retries = 2 } = {}) {
  if (!devicesAvailable()) {
    return {
      ok: false,
      error:
        'Device testing needs the installed extension. Load the built popup as an extension first.',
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
      'The device background worker is not running. Reload the extension, then open the popup again.',
  }
}

export async function loadCatalog() {
  const url = ext?.runtime?.getURL
    ? ext.runtime.getURL('devices.json')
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
