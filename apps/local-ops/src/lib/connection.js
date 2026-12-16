export const DEFAULT_BASE_URL = 'http://127.0.0.1:7681'
export const CONNECTION_KEY = 'ops.connection'
export const THEME_KEY = 'ops.colorScheme'

// Accepts the URL the server prints (`http://127.0.0.1:7681/?t=…`), the bare
// token, or a base URL plus token pasted separately.
export function parseConnection(input, fallbackUrl = DEFAULT_BASE_URL) {
  const raw = String(input ?? '').trim()
  if (!raw) return null

  if (/^[0-9a-f]{32,}$/i.test(raw)) {
    return { baseUrl: normalizeBaseUrl(fallbackUrl), token: raw }
  }

  try {
    const url = new URL(raw)
    const token = url.searchParams.get('t') ?? url.searchParams.get('token')
    if (!token) return null
    return { baseUrl: url.origin, token }
  } catch {
    return null
  }
}

export function normalizeBaseUrl(value) {
  try {
    return new URL(value).origin
  } catch {
    return DEFAULT_BASE_URL
  }
}

export function connectionLabel(connection) {
  if (!connection) return 'Not connected'
  try {
    return new URL(connection.baseUrl).host
  } catch {
    return connection.baseUrl
  }
}
