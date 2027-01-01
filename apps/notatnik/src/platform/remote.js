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

export async function fetchRemoteText(input, request = {}) {
  const url = rewriteRawUrl(input)
  const method = String(request.method || 'GET').toUpperCase()
  const headers = request.headers && typeof request.headers === 'object' ? request.headers : {}
  const body = method === 'GET' || method === 'HEAD' ? undefined : request.body ?? undefined
  let response
  try {
    response = await fetch(url, {
      method,
      headers,
      body,
      credentials: 'omit',
      redirect: 'follow',
    })
  } catch (error) {
    throw new Error(`Could not reach ${url}. ${error.message}`)
  }
  const contentType = response.headers.get('content-type') ?? ''
  if (!isFetchable(contentType)) {
    throw new Error(`That address returns ${contentType.split(';')[0] || 'a binary file'}, not text`)
  }
  const disposition = response.headers.get('content-disposition') ?? ''
  const match = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(disposition)
  const name = match ? decodeURIComponent(match[1]) : fileNameFromUrl(response.url || url)
  const text = await response.text()
  return {
    text,
    name,
    contentType,
    finalUrl: response.url || url,
    status: response.status,
    statusText: response.statusText,
    ok: response.ok,
    headers: Object.fromEntries(response.headers.entries()),
    bytes: new TextEncoder().encode(text).length,
    fetchedAt: Date.now(),
    fetchMode: 'browser',
  }
}
