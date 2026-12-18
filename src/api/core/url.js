// URL canonicalisation. Two links that point at the same page must produce the
// same string, because the hash of that string is the duplicate key.
//
// Rules, in order:
//   - http and https only, lowercased scheme and host
//   - trailing dot on the host removed, default port removed
//   - tracking parameters stripped, the rest sorted by name then value
//   - empty path becomes "/", other paths lose their trailing slash
//   - an empty or bare "#" fragment is dropped, a real one is kept

const TRACKING = new Set([
  'fbclid',
  'gclid',
  'igshid',
  'mc_cid',
  'mc_eid',
  'msclkid',
  'ref_src',
  'ref_url',
  'yclid',
])

const TRACKING_PREFIXES = ['utm_']

function isTracking(name) {
  const lower = name.toLowerCase()
  if (TRACKING.has(lower)) return true
  return TRACKING_PREFIXES.some((prefix) => lower.startsWith(prefix))
}

export function parseUrl(input) {
  if (typeof input !== 'string' || input.trim() === '') return null
  let value = input.trim()
  // A bare host is a common paste from a browser field; assume https.
  if (!/^[a-z][a-z0-9+.-]*:/i.test(value)) value = `https://${value}`
  let url
  try {
    url = new URL(value)
  } catch {
    return null
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
  return url
}

export function canonicalUrl(input) {
  const url = parseUrl(input)
  if (!url) return null

  // A trailing dot is the same host; "www." is not stripped on purpose, since
  // example.com and www.example.com are not guaranteed to serve the same page.
  const host = url.hostname.toLowerCase().replace(/\.$/, '')

  const defaultPort =
    (url.protocol === 'http:' && url.port === '80') ||
    (url.protocol === 'https:' && url.port === '443')
  const port = defaultPort || !url.port ? '' : `:${url.port}`

  let path = url.pathname || '/'
  if (path.length > 1 && path.endsWith('/')) path = path.replace(/\/+$/, '')
  if (path === '') path = '/'

  const entries = []
  for (const [name, value] of url.searchParams) {
    if (isTracking(name)) continue
    entries.push([name, value])
  }
  entries.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0))

  const query = new URLSearchParams()
  for (const entry of entries) query.append(entry[0], entry[1])
  const search = query.toString()

  const hash = url.hash === '#' ? '' : url.hash

  return `${url.protocol}//${host}${port}${path}${search ? `?${search}` : ''}${hash}`
}

export function domainOf(canonical) {
  try {
    return new URL(canonical).hostname
  } catch {
    return ''
  }
}

export function isHttpUrl(input) {
  return parseUrl(input) !== null
}
