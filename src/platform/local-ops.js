// Local Ops companion fetch. The server on the user's machine can reach hosts
// the browser cannot; the extension asks for localhost access only when used.

import { fileNameFromUrl, originPattern } from '../lib/url.js'

export const DEFAULT_LOCAL_OPS_URL = 'http://127.0.0.1:23001'

export function normalizeLocalOpsUrl(input) {
  const value = String(input || DEFAULT_LOCAL_OPS_URL).trim().replace(/\/+$/, '')
  return value || DEFAULT_LOCAL_OPS_URL
}

async function ensureLocalOpsAccess(baseUrl) {
  const pattern = originPattern(baseUrl)
  if (!pattern || !globalThis.chrome?.permissions) return true
  try {
    const granted = await chrome.permissions.contains({ origins: [pattern] })
    if (granted) return true
    return await chrome.permissions.request({ origins: [pattern] })
  } catch {
    return false
  }
}

export async function pingLocalOps(baseUrl) {
  const base = normalizeLocalOpsUrl(baseUrl)
  const request = () =>
    fetch(`${base}/api/ping`, { headers: { 'x-local-ops-client': 'extension' } })
  let response
  try {
    response = await request()
  } catch (error) {
    const allowed = await ensureLocalOpsAccess(base)
    if (!allowed) throw new Error('Access to the Local Ops server was not granted')
    response = await request()
  }
  if (!response.ok) throw new Error(`Local Ops returned ${response.status}`)
  return response.json()
}

export async function fetchViaLocalOps({ baseUrl, token, url, method = 'GET', headers = {}, body = null }) {
  const base = normalizeLocalOpsUrl(baseUrl)
  const send = () =>
    fetch(`${base}/api/fetch`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-local-ops-client': 'extension',
        ...(token ? { 'x-token': token } : {}),
      },
      body: JSON.stringify({
        url,
        method,
        headers,
        body: method === 'GET' || method === 'HEAD' ? null : body,
        maxBytes: 2 * 1024 * 1024,
        timeoutMs: 15000,
      }),
    })

  let response
  try {
    response = await send()
  } catch (error) {
    const allowed = await ensureLocalOpsAccess(base)
    if (!allowed) throw new Error(`Could not reach Local Ops at ${base}: ${error.message}`)
    try {
      response = await send()
    } catch (next) {
      throw new Error(`Could not reach Local Ops at ${base}: ${next.message}`)
    }
  }

  let payload
  try {
    payload = await response.json()
  } catch {
    throw new Error(`Local Ops returned an invalid response (${response.status})`)
  }
  if (!response.ok) throw new Error(payload?.error || `Local Ops returned ${response.status}`)
  if (typeof payload.text !== 'string') throw new Error('Local Ops returned no text')

  return {
    text: payload.text,
    name: fileNameFromUrl(payload.finalUrl || url),
    contentType: payload.contentType ?? '',
    finalUrl: payload.finalUrl ?? url,
    status: payload.status ?? null,
    statusText: payload.statusText ?? '',
    headers: payload.headers ?? {},
    bytes: payload.bytes ?? new TextEncoder().encode(payload.text).length,
    duration: payload.ms ?? null,
    fetchMode: 'local-ops',
  }
}
