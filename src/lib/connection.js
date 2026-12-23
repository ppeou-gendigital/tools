// The port the server listens on unless PORT says otherwise. Discovery probes
// this list and nowhere else, so the default is derived from it: one edit moves
// both, and the probe can never look at a port the server has left.
export const DISCOVERY_PORTS = [23001]
export const DEFAULT_BASE_URL = `http://127.0.0.1:${DISCOVERY_PORTS[0]}`
export const CONNECTION_KEY = 'ops.connection'
export const THEME_KEY = 'ops.colorScheme'

// Accepts the URL the server prints (`http://127.0.0.1:23001/?t=…`), the bare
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


// Finds a running server without a token: the store routes accept an extension
// origin precisely so this probe can be made before pairing. The token is still
// required for everything else. An answer only counts when it says it is
// local-ops, so another dev server on the port is not mistaken for this one.
export async function discoverServer({
  ports = DISCOVERY_PORTS,
  timeout = 700,
  fetchImpl = globalThis.fetch,
} = {}) {
  for (const port of ports) {
    const baseUrl = `http://127.0.0.1:${port}`
    const controller = typeof AbortController === 'function' ? new AbortController() : null
    const timer = controller ? setTimeout(() => controller.abort(), timeout) : null
    try {
      const response = await fetchImpl(`${baseUrl}/api/ping`, {
        method: 'GET',
        cache: 'no-store',
        signal: controller?.signal ?? undefined,
        headers: { accept: 'application/json' },
      })
      const text = await response.text?.()
      if (!response.ok) continue
      let info = null
      try {
        info = JSON.parse(text ?? '')
      } catch {
        info = null
      }
      if (info?.app === 'local-ops') return baseUrl
    } catch {
      // no server on this port
    } finally {
      if (timer) clearTimeout(timer)
    }
  }
  return null
}
