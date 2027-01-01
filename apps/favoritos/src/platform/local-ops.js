// The local-ops store: the service on 127.0.0.1:23001 keeps named JSON
// documents on disk, and `favoritos` is one of them. Both browser profiles read
// and write that one document, so the server copy is what they are both looking
// at. Nothing here touches the database; it finds the service and moves bytes.
//
// Discovery needs no token: the store routes accept an extension origin, which
// a web page cannot forge, so a fresh profile finds a running server by itself.

export const LOCAL_OPS_PORTS = [23001]
export const DEFAULT_LOCAL_OPS_URL = `http://127.0.0.1:${LOCAL_OPS_PORTS[0]}`
export const STORE_NAME = 'favoritos'

export function normalizeBaseUrl(value) {
  try {
    return new URL(value).origin
  } catch {
    return DEFAULT_LOCAL_OPS_URL
  }
}

export function connectionLabel(connection) {
  if (!connection) return ''
  try {
    return new URL(connection.baseUrl).host
  } catch {
    return connection.baseUrl
  }
}

export function storeUrl(connection, name = STORE_NAME) {
  return `${connection.baseUrl}/api/store/${encodeURIComponent(name)}`
}

export class LocalOpsError extends Error {
  constructor(message, { code = 'failed', status = 0, stamp = null, updatedAt = null } = {}) {
    super(message)
    this.name = 'LocalOpsError'
    this.code = code
    this.status = status
    this.stamp = stamp
    this.updatedAt = updatedAt
  }
}

// The first candidate port whose ping says it is local-ops. Another dev server
// on the port is passed over, and the name check costs one JSON.parse.
export async function discoverLocalOps({
  fetchImpl = globalThis.fetch,
  ports = LOCAL_OPS_PORTS,
  timeout = 700,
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
      if (info?.app === 'local-ops') return { baseUrl, token: '' }
    } catch {
      // nothing on this port
    } finally {
      if (timer) clearTimeout(timer)
    }
  }
  return null
}

function header(response, name) {
  try {
    return response?.headers?.get?.(name) ?? null
  } catch {
    return null
  }
}

function stripQuotes(value) {
  return typeof value === 'string' ? value.replace(/^W\//i, '').replace(/^"(.*)"$/, '$1') : null
}

export function createLocalOps({ fetchImpl = globalThis.fetch } = {}) {
  async function call(connection, path, init = {}) {
    const url = `${connection.baseUrl}${path}`
    let response
    try {
      response = await fetchImpl(url, {
        ...init,
        cache: 'no-store',
        headers: {
          accept: 'application/json',
          // Chrome drops Origin when an extension holds a host permission for
          // the URL; this header is the fallback signal the server trusts.
          'x-local-ops-client': 'extension',
          ...(connection.token ? { 'x-token': connection.token } : {}),
          ...(init.headers ?? {}),
        },
      })
    } catch (cause) {
      const detail = String(cause?.message ?? '').trim()
      throw new LocalOpsError(
        detail && detail !== 'Failed to fetch'
          ? `Could not reach ${connectionLabel(connection)}. ${detail}`
          : `Could not reach ${connectionLabel(connection)}.`,
        { code: 'offline' },
      )
    }

    const text = await response.text().catch(() => '')

    if (response.status === 401 || response.status === 403) {
      throw new LocalOpsError('local-ops refused the token.', {
        code: 'auth',
        status: response.status,
      })
    }

    if (response.status === 409) {
      let body = null
      try {
        body = JSON.parse(text)
      } catch {
        body = null
      }
      throw new LocalOpsError('The server copy moved since it was read.', {
        code: 'conflict',
        status: 409,
        stamp: body?.details?.stamp ?? stripQuotes(header(response, 'etag')),
        updatedAt: body?.details?.updatedAt ?? header(response, 'x-store-updated-at'),
      })
    }

    if (!response.ok && response.status !== 404) {
      let body = null
      try {
        body = JSON.parse(text)
      } catch {
        body = null
      }
      throw new LocalOpsError(body?.error ?? `local-ops answered ${response.status}.`, {
        code: 'failed',
        status: response.status,
      })
    }

    return { response, text }
  }

  return {
    // `null` means the store has never been written — different from an empty
    // document, which the caller has to tell apart to know which side seeds.
    async read(connection, name = STORE_NAME) {
      const { response, text } = await call(connection, `/api/store/${encodeURIComponent(name)}`)
      if (response.status === 404) return null
      return {
        text,
        stamp: stripQuotes(header(response, 'etag')),
        updatedAt: header(response, 'x-store-updated-at'),
        bytes: new TextEncoder().encode(text).length,
      }
    },

    async write(connection, text, { name = STORE_NAME, ifMatch = null } = {}) {
      const { response, text: body } = await call(connection, `/api/store/${encodeURIComponent(name)}`, {
        method: 'PUT',
        headers: {
          'content-type': 'application/json',
          ...(ifMatch ? { 'if-match': `"${ifMatch}"` } : {}),
        },
        body: text,
      })

      let saved = null
      try {
        saved = JSON.parse(body)
      } catch {
        saved = null
      }

      return {
        stamp: saved?.stamp ?? stripQuotes(header(response, 'etag')) ?? null,
        updatedAt: saved?.updatedAt ?? header(response, 'x-store-updated-at') ?? null,
        bytes: saved?.bytes ?? text.length,
      }
    },
  }
}
