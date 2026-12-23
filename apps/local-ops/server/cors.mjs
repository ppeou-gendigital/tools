// Which pages may call the local API.
//
// The token, not the origin, is what gates the API: this list only decides
// whether a browser is allowed to read the response. Each browser gives an
// extension page its own scheme, so all three have to be trusted or the
// dashboard works in Chrome and fails everywhere else.
const EXTENSION_SCHEMES = [
  'chrome-extension://',
  'moz-extension://',
  'safari-web-extension://',
]

// An extension page is the one caller the store routes accept without a token:
// the browser will not let a site forge `chrome-extension://`, so this is the
// same boundary the pairing flow already uses.
export function isExtensionOrigin(origin) {
  return typeof origin === 'string' && EXTENSION_SCHEMES.some((scheme) => origin.startsWith(scheme))
}

// Which caller is an extension. The Origin header is the primary signal, but
// Chrome omits it when the extension holds a host permission for the URL — the
// dashboard has one — so such a request identifies itself with a header
// instead. A web page cannot send that header: it is not in
// `access-control-allow-headers`, so its preflight fails.
export function isExtensionCaller(origin, clientHeader) {
  if (isExtensionOrigin(origin)) return true
  if (origin) return false
  return typeof clientHeader === 'string' && clientHeader.toLowerCase() === 'extension'
}

export function allowedOrigin(origin) {
  if (!origin) return null
  if (EXTENSION_SCHEMES.some((scheme) => origin.startsWith(scheme))) {
    return origin
  }
  // Any local port: the Vite dev server for previews, and the pairing page.
  try {
    const url = new URL(origin)
    if (
      url.protocol === 'http:' &&
      (url.hostname === '127.0.0.1' || url.hostname === 'localhost')
    ) {
      return origin
    }
  } catch {
    return null
  }
  return null
}

export function corsHeaders(origin) {
  if (!origin) return {}
  return {
    'access-control-allow-origin': origin,
    'access-control-allow-methods': 'GET, POST, PUT, DELETE, OPTIONS',
    // `if-match` is what makes a store write conditional; without it the
    // preflight refuses the header and every save is a blind overwrite.
    // `x-local-ops-client` may be sent by an extension; a page that sends it
    // gets no trust (its Origin is present), so allowing it here is safe.
    'access-control-allow-headers': 'content-type, x-token, if-match, x-local-ops-client',
    // A cross-origin reader only sees headers named here, so the ETag (the
    // stamp a conditional write sends back) has to be exposed explicitly.
    'access-control-expose-headers': 'etag, x-store-updated-at',
    'access-control-allow-private-network': 'true',
    'access-control-max-age': '600',
    vary: 'origin',
  }
}
