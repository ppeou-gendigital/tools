// Remote document helpers. GitHub and GitLab show HTML on their blob pages;
// an editor needs the raw file behind them.

export function ensureScheme(input) {
  const value = String(input ?? '').trim()
  if (!value) return ''
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(value)) return value
  return `https://${value.replace(/^\/+/, '')}`
}

export function rewriteRawUrl(input) {
  const url = ensureScheme(input)
  let parsed
  try {
    parsed = new URL(url)
  } catch {
    return url
  }

  const host = parsed.hostname.toLowerCase()
  const parts = parsed.pathname.split('/').filter(Boolean)

  if (host === 'github.com' && parts.length >= 5 && (parts[2] === 'blob' || parts[2] === 'raw')) {
    const [owner, repo, , ...rest] = parts
    return `https://raw.githubusercontent.com/${owner}/${repo}/${rest.join('/')}`
  }

  if (host === 'www.github.com' && parts.length >= 5) {
    return rewriteRawUrl(`https://github.com/${parts.join('/')}`)
  }

  if (host === 'gitlab.com' && parts.includes('-')) {
    const index = parts.indexOf('-')
    if (parts[index + 1] === 'blob') {
      const next = [...parts]
      next[index + 1] = 'raw'
      return `https://gitlab.com/${next.join('/')}`
    }
  }

  return parsed.toString()
}

export function fileNameFromUrl(input) {
  try {
    const parsed = new URL(input)
    const name = decodeURIComponent(parsed.pathname.split('/').filter(Boolean).at(-1) ?? '')
    if (name) return name
    return parsed.hostname || 'remote.txt'
  } catch {
    return 'remote.txt'
  }
}

export function originPattern(input) {
  try {
    return `${new URL(input).origin}/*`
  } catch {
    return null
  }
}

export function isFetchable(contentType) {
  const type = String(contentType ?? '').toLowerCase()
  if (!type) return true
  return (
    type.startsWith('text/') ||
    type.includes('json') ||
    type.includes('xml') ||
    type.includes('javascript') ||
    type.includes('yaml') ||
    type.includes('svg') ||
    type.includes('x-sh')
  )
}
