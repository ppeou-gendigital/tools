// Compare tabs must identify the source, not just the page title. Two pages can
// share a <title> across stage and production; the host and path are what tell
// them apart.

import { parseUrl } from './urlparts.js'

export function compareSources(spec) {
  if (!spec) return []
  return spec.sources ?? [spec.left, spec.right].filter(Boolean)
}

function parsedUrl(source) {
  const raw = source.meta?.finalUrl || source.url || source.tabUrl
  if (!raw) return null
  try {
    return new URL(raw)
  } catch {
    return null
  }
}

export function sourcePath(source) {
  if (!source) return ''
  const url = parsedUrl(source)
  if (url) {
    const path = `${url.hostname}${url.pathname}${url.search}`.replace(/\/$/, '')
    return path || url.hostname
  }
  if (source.path) return source.path
  return source.title || 'Source'
}

function shortenSegments(prefix, pathname) {
  const segments = pathname.split('/').filter(Boolean)
  if (segments.length <= 2) return `${prefix}${pathname}`
  return `${prefix}/…/${segments.slice(-2).join('/')}`
}

// Tab labels need to stay readable next to file tabs. Keep the host (stage and
// production differ there) and the last two path segments.
export function sourceShortLabel(source) {
  if (!source) return ''
  const url = parsedUrl(source)
  if (url) {
    const pathname = url.pathname.replace(/\/$/, '')
    const shortened = pathname ? shortenSegments(url.hostname, pathname) : url.hostname
    return `${shortened}${url.search}`
  }
  if (source.path) {
    const parts = source.path.split('/').filter(Boolean)
    if (parts.length > 3) return `/…/${parts.slice(-2).join('/')}`
    return source.path
  }
  return source.title || 'Source'
}

export function sourceLabel(source) {
  return sourceShortLabel(source)
}

export function sourceTooltip(source, index) {
  const lines = []
  lines.push(`${index + 1}. ${source.title || sourcePath(source)}`)
  const requested = source.url || source.tabUrl
  const final = source.meta?.finalUrl
  if (requested) lines.push(requested)
  if (final && final !== requested) lines.push(`→ ${final}`)
  if (!requested && !final && source.path) lines.push(source.path)
  const meta = source.meta
  const localKind = source.kind === 'doc' || source.kind === 'file' || source.kind === 'clipboard'
  if (meta && !localKind) {
    const status = meta.status ? `${meta.status} ${meta.statusText || ''}`.trim() : ''
    const fetched = meta.fetchedAt
      ? `fetched ${new Date(meta.fetchedAt).toLocaleString()}`
      : ''
    const details = [status, meta.contentType, meta.fetchMode, fetched]
      .filter(Boolean)
      .join(' · ')
    if (details) lines.push(details)
    if (meta.error) lines.push(`error: ${meta.error}`)
  }
  if (source.tabExtract) lines.push(source.tabExtract === 'fetch' ? 'page fetch' : 'rendered DOM')
  return lines.join('\n')
}

export function compareTabTitle(spec) {
  if (spec?.kind === 'urls') return urlCompareTitle(spec)
  const sources = compareSources(spec)
  if (!sources.length) return 'Compare'
  if (sources.length === 1) return sourceLabel(sources[0])
  if (sources.length === 2) return `${sourceLabel(sources[0])} ↔ ${sourceLabel(sources[1])}`
  return `${sourceLabel(sources[0])} +${sources.length - 1}`
}

// A URL compare tab is identified by its addresses, not by a page title.
export function urlCompareTitle(spec) {
  const urls = Array.isArray(spec.urls)
    ? spec.urls
    : [
        { text: spec.a ?? '' },
        { text: spec.b ?? '' },
      ]
  if (urls.every((entry) => !String(entry?.text ?? '').trim())) return 'URL compare'
  const label = (text) => {
    const parsed = parseUrl(text)
    if (!parsed.text) return 'empty'
    if (parsed.host) return parsed.host
    const short = parsed.path || parsed.text
    return short.length > 22 ? `${short.slice(0, 21)}…` : short
  }
  const labels = urls.map((entry) => label(entry?.text ?? ''))
  if (labels.length <= 2) return labels.join(' ↔ ')
  return `${labels[0]} +${labels.length - 1}`
}

export function compareTooltip(spec) {
  if (spec?.kind === 'urls') {
    const urls = Array.isArray(spec.urls)
      ? spec.urls
      : [
          { text: spec.a ?? '' },
          { text: spec.b ?? '' },
        ]
    const lines = ['URL comparison', `Reference: ${spec.referenceIndex ? 'column ' + String.fromCharCode(65 + spec.referenceIndex) : 'A'}`]
    urls.forEach((entry, index) => {
      lines.push(`${String.fromCharCode(65 + index)}: ${entry?.text || '(empty)'}`)
    })
    return lines.join('\n')
  }
  const sources = compareSources(spec)
  if (!sources.length) return 'Comparison'
  return sources.map(sourceTooltip).join('\n\n')
}
