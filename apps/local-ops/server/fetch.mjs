// Server-side text fetch for the compare picker. This is what lets the
// extension reach intranet hosts that the browser itself cannot resolve.

import { HttpError } from './jobs.mjs'

const DEFAULT_TIMEOUT = 15_000
const MAX_TIMEOUT = 60_000
const DEFAULT_MAX_BYTES = 2 * 1024 * 1024
const MAX_BYTES = 5 * 1024 * 1024
const MAX_REDIRECTS = 5

function validateUrl(input) {
  let url
  try {
    url = new URL(String(input ?? ''))
  } catch {
    throw new HttpError(400, 'Invalid URL')
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new HttpError(400, 'Only http and https URLs are supported')
  }
  if (url.username || url.password) {
    throw new HttpError(400, 'Credentials must be sent as headers, not in the URL')
  }
  return url.toString()
}

function headersObject(headers) {
  const out = {}
  for (const [name, value] of headers.entries()) {
    if (['set-cookie', 'connection', 'keep-alive', 'transfer-encoding'].includes(name.toLowerCase())) {
      continue
    }
    out[name] = value
  }
  return out
}

function textLike(contentType) {
  const value = String(contentType ?? '').toLowerCase()
  if (!value) return true
  return (
    value.startsWith('text/') ||
    value.includes('json') ||
    value.includes('xml') ||
    value.includes('javascript') ||
    value.includes('yaml') ||
    value.includes('svg') ||
    value.includes('x-sh')
  )
}

export function sanitizeRequestHeaders(input) {
  const out = {}
  for (const [name, value] of Object.entries(input ?? {})) {
    const lower = name.toLowerCase()
    if (['host', 'content-length', 'connection', 'transfer-encoding'].includes(lower)) continue
    out[name] = String(value)
  }
  return out
}

async function readBounded(response, maxBytes) {
  if (!response.body) return new Uint8Array()
  const reader = response.body.getReader()
  const chunks = []
  let size = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > maxBytes) {
      await reader.cancel()
      throw new HttpError(413, `Response is larger than ${Math.round(maxBytes / 1024 / 1024)} MB`)
    }
    chunks.push(value)
  }
  const merged = new Uint8Array(size)
  let offset = 0
  for (const chunk of chunks) {
    merged.set(chunk, offset)
    offset += chunk.byteLength
  }
  return merged
}

export async function proxyFetch(input, fetchImpl = globalThis.fetch) {
  const url = validateUrl(input?.url)
  const method = String(input?.method || 'GET').toUpperCase()
  const headers = sanitizeRequestHeaders(input?.headers)
  const body = method === 'GET' || method === 'HEAD' ? undefined : input?.body ?? undefined
  const timeoutMs = Math.min(
    MAX_TIMEOUT,
    Math.max(1_000, Number(input?.timeoutMs) || DEFAULT_TIMEOUT),
  )
  const maxBytes = Math.min(
    MAX_BYTES,
    Math.max(1024, Number(input?.maxBytes) || DEFAULT_MAX_BYTES),
  )
  const started = Date.now()
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)

  try {
    const response = await fetchImpl(url, {
      method,
      headers,
      body,
      redirect: 'follow',
      signal: controller.signal,
    })
    const contentType = response.headers.get('content-type') ?? ''
    if (!textLike(contentType)) {
      throw new HttpError(415, `The response is ${contentType || 'binary'}, not text`)
    }
    const bytes = await readBounded(response, maxBytes)
    const text = new TextDecoder().decode(bytes)
    return {
      ok: response.ok,
      status: response.status,
      statusText: response.statusText,
      finalUrl: response.url || url,
      contentType,
      headers: headersObject(response.headers),
      text,
      bytes: bytes.byteLength,
      ms: Date.now() - started,
    }
  } catch (error) {
    if (error?.name === 'AbortError') throw new HttpError(504, `Fetch timed out after ${timeoutMs} ms`)
    throw error
  } finally {
    clearTimeout(timer)
  }
}
