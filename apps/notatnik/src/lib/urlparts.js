// Byte-preserving URL splitting for the URL comparison view. `new URL()`
// normalises percent-escapes, drops default ports and rewrites the query, which
// is exactly the evidence a CTA audit is looking for, so the pieces are split
// by hand and kept raw.

const SCHEME = /^([a-z][a-z0-9+.-]*):/i
// Host and optional port, with or without a scheme. Deliberately conservative:
// a bare word is treated as a relative path, not a host.
const HOSTNAME =
  /^(?:(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}|localhost|\[[0-9a-f:.]+\])(?::\d*)?$/i

// decodeURIComponent throws on malformed escapes. A CTA copied out of an email
// can contain one, so decode what is valid and leave the rest verbatim instead
// of failing the whole comparison.
export function decodeComponent(raw, { plusAsSpace = false } = {}) {
  let text = String(raw ?? '')
  if (plusAsSpace) text = text.replace(/\+/g, ' ')
  try {
    return decodeURIComponent(text)
  } catch {
    return text.replace(/(?:%[0-9a-f]{2})+/gi, (sequence) => {
      try {
        return decodeURIComponent(sequence)
      } catch {
        return sequence
      }
    })
  }
}

export function parseQuery(query, { plusAsSpace = true } = {}) {
  const text = String(query ?? '')
  if (!text) return { params: [], trailingSeparator: false }
  const parts = text.split('&')
  const trailingSeparator = parts[parts.length - 1] === ''
  const params = []
  parts.forEach((part, index) => {
    if (part === '') return
    const equals = part.indexOf('=')
    const rawKey = equals === -1 ? part : part.slice(0, equals)
    const rawValue = equals === -1 ? null : part.slice(equals + 1)
    params.push({
      index,
      raw: part,
      rawKey,
      rawValue,
      hasEquals: equals !== -1,
      // `+` means space in values only; in a key it is a literal plus.
      key: decodeComponent(rawKey),
      value: rawValue == null ? null : decodeComponent(rawValue, { plusAsSpace }),
    })
  })
  return { params, trailingSeparator }
}

export function parseUrl(input) {
  const raw = String(input ?? '')
  const text = raw.trim()
  const empty = {
    ok: false,
    raw,
    text: '',
    scheme: '',
    userinfo: '',
    host: '',
    port: '',
    path: '',
    query: null,
    fragment: null,
    fragmentPath: null,
    fragmentQuery: null,
    params: [],
    fragmentParams: [],
    trailingSeparator: false,
    isAbsolute: false,
  }
  if (!text) return empty

  const hashAt = text.indexOf('#')
  const beforeHash = hashAt === -1 ? text : text.slice(0, hashAt)
  const fragment = hashAt === -1 ? null : text.slice(hashAt + 1)

  let rest = beforeHash
  let scheme = ''
  const schemeMatch = SCHEME.exec(rest)
  if (schemeMatch) {
    const candidate = schemeMatch[1]
    const after = rest.slice(schemeMatch[0].length)
    // "example.com:8080/x" matches the scheme pattern; a dotted candidate is a
    // host and port, not a scheme.
    if (after.startsWith('//') || !candidate.includes('.')) {
      scheme = candidate
      rest = after
    }
  }

  let authority = null
  let path = ''
  if (rest.startsWith('//')) {
    const body = rest.slice(2)
    const end = body.search(/[/?#]/)
    authority = end === -1 ? body : body.slice(0, end)
    path = end === -1 ? '' : body.slice(end)
  } else {
    // "example.com:8080/x" has no scheme and no "//", but the first segment is
    // still a host. A bare word is a relative path instead.
    const match = /^([^/?#]+)([\s\S]*)$/.exec(rest)
    const first = match?.[1] ?? ''
    if (!scheme && HOSTNAME.test(first)) {
      authority = first
      path = match[2]
    } else {
      path = rest
    }
  }

  let userinfo = ''
  let host = ''
  let port = ''
  if (authority != null) {
    const at = authority.lastIndexOf('@')
    const hostPart = at === -1 ? authority : authority.slice(at + 1)
    userinfo = at === -1 ? '' : authority.slice(0, at)
    if (hostPart.startsWith('[')) {
      const close = hostPart.indexOf(']')
      host = close === -1 ? hostPart : hostPart.slice(0, close + 1)
      const tail = close === -1 ? '' : hostPart.slice(close + 1)
      if (tail.startsWith(':')) port = tail.slice(1)
    } else {
      const colon = hostPart.lastIndexOf(':')
      if (colon !== -1 && /^\d*$/.test(hostPart.slice(colon + 1))) {
        host = hostPart.slice(0, colon)
        port = hostPart.slice(colon + 1)
      } else {
        host = hostPart
      }
    }
  }

  const queryAt = path.indexOf('?')
  let query = null
  if (queryAt !== -1) {
    query = path.slice(queryAt + 1)
    path = path.slice(0, queryAt)
  }

  let fragmentPath = fragment
  let fragmentQuery = null
  if (fragment != null) {
    const fragmentAt = fragment.indexOf('?')
    if (fragmentAt !== -1) {
      fragmentPath = fragment.slice(0, fragmentAt)
      fragmentQuery = fragment.slice(fragmentAt + 1)
    }
  }

  const { params, trailingSeparator } = parseQuery(query ?? '', { plusAsSpace: true })
  const { params: fragmentParams } = parseQuery(fragmentQuery ?? '', { plusAsSpace: true })

  return {
    ok: Boolean(host || path || scheme || fragment),
    raw,
    text,
    scheme,
    userinfo,
    host,
    port,
    path,
    query,
    fragment,
    fragmentPath,
    fragmentQuery,
    params,
    fragmentParams,
    trailingSeparator,
    isAbsolute: Boolean(scheme || host),
  }
}

export function formatQuery(params, { sort = false } = {}) {
  const list = [...params]
  if (sort) list.sort((left, right) => left.key.localeCompare(right.key) || left.index - right.index)
  return list.map((param) => param.raw).join('&')
}

// Rebuilds a URL from its parts, optionally with the query sorted, so the two
// sides can be copied as something diff-friendly.
export function buildUrl(parsed, { sort = false } = {}) {
  let out = ''
  if (parsed.scheme) out += `${parsed.scheme}:`
  if (parsed.host || parsed.userinfo) out += '//'
  if (parsed.userinfo) out += `${parsed.userinfo}@`
  out += parsed.host
  if (parsed.port) out += `:${parsed.port}`
  out += parsed.path
  if (parsed.query != null) out += `?${formatQuery(parsed.params, { sort })}`
  if (parsed.fragment != null) out += `#${parsed.fragment}`
  return out
}
