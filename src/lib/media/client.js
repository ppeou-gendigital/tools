const UNREACHABLE =
  /Receiving end does not exist|Could not establish connection|message port closed/i

export function mediaAvailable() {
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
            error: 'The AEM Jump worker did not answer.',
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

// The MV3 service worker starts lazily, so the first message after reloading
// the extension can land before the listener exists. Retry briefly.
export async function sendMediaMessage(message, { retries = 2 } = {}) {
  if (!mediaAvailable()) {
    return {
      ok: false,
      error:
        'The media panel needs the installed extension. Reload AEM Jump on chrome://extensions.',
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
      'The AEM Jump worker is not running. Reload the extension on chrome://extensions, then reopen DevTools.',
  }
}
