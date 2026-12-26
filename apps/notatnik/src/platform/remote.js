// Fetching remote documents. In the extension, access is granted per origin on
// first use; on the dev server, the browser's CORS rules apply instead.

import { fileNameFromUrl, isFetchable, originPattern, rewriteRawUrl } from '../lib/url.js'

export function hasPermissionsApi() {
  return Boolean(globalThis.chrome?.permissions?.request)
}

export async function requestOriginPermission(url) {
  const pattern = originPattern(url)
  if (!pattern) return false
  if (!hasPermissionsApi()) return true
  try {
    // Request directly: an already-granted origin resolves true without a
    // prompt, and requesting synchronously keeps the user gesture alive.
    return await chrome.permissions.request({ origins: [pattern] })
  } catch (error) {
    console.warn('notatnik: permission request failed', error)
    return false
  }
}

export async function fetchRemoteText(input) {
  const url = rewriteRawUrl(input)
  let response
  try {
    response = await fetch(url, { credentials: 'omit', redirect: 'follow' })
  } catch (error) {
    throw new Error(`Could not reach ${url}. ${error.message}`)
  }
  if (!response.ok) throw new Error(`${response.status} ${response.statusText} for ${url}`)
  const contentType = response.headers.get('content-type') ?? ''
  if (!isFetchable(contentType)) {
    throw new Error(`That address returns ${contentType.split(';')[0] || 'a binary file'}, not text`)
  }
  const disposition = response.headers.get('content-disposition') ?? ''
  const match = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(disposition)
  const name = match ? decodeURIComponent(match[1]) : fileNameFromUrl(response.url || url)
  const text = await response.text()
  return { text, contentType, finalUrl: response.url || url, name }
}
