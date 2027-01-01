import { extensionAvailable } from '../extension.js'
import { ext } from '../webext.js'

const UNREACHABLE =
  /Receiving end does not exist|Could not establish connection|message port closed/i

export function mediaAvailable() {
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
        error: 'The media background worker did not answer.',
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
 * The background worker starts lazily in every browser, so the first message
 * after an extension reload can land before the listener exists. Retry
 * briefly, then return instructions instead of the raw browser error.
 */
export async function sendMediaMessage(message, { retries = 2 } = {}) {
  if (!mediaAvailable()) {
    return {
      ok: false,
      error:
        'Media previews need the installed extension. Load the built popup as an extension first.',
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
      'The media background worker is not running. Reload the extension, then open the popup again.',
  }
}
