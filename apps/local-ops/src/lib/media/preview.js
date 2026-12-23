// Media descriptors shared by the page hover card and the DevTools panel.
// Everything here reads from the DOM the page already loaded — no network
// requests, no resolution of new URLs beyond the asset the browser fetched.

const DAM_START = '/content/dam/'
const RENDITION_MARKERS = [
  '/_jcr_content/renditions/',
  '/jcr:content/renditions/',
]

const absolutize = (url, base) => {
  if (!url) return ''
  try {
    return new URL(url, base || 'https://example.invalid/').href
  } catch {
    return url
  }
}

function number(value) {
  return Number.isFinite(value) ? value : 0
}

export function clamp(value, min, max) {
  if (max < min) return min
  return Math.min(Math.max(value, min), max)
}

export function formatFromUrl(url) {
  if (!url) return null

  const data = /^data:([\w.+-]+\/[\w.+-]+)/i.exec(url)
  if (data) {
    const subtype = data[1].split('/')[1].toLowerCase()
    if (subtype === 'svg+xml') return 'svg'
    return subtype.replace(/\+.*$/, '')
  }

  let pathname = url
  try {
    pathname = new URL(url, 'https://example.invalid/').pathname
  } catch {
    // Keep the raw string; the regex below still finds an extension.
  }
  const segment = pathname.split('/').filter(Boolean).pop() ?? ''
  const match = /\.([a-z0-9]{2,5})$/i.exec(segment)
  return match ? match[1].toLowerCase() : null
}

function labelRendition(rendition) {
  const clean = decodeURIComponent(rendition.split('?')[0] ?? '')
  const web = /^cq5dam\.([a-z0-9]+)\.(\d+)\.(\d+)\.([a-z0-9]+)$/i.exec(clean)
  if (web) return `${web[1]} ${web[2]}×${web[3]}`
  if (/^original/i.test(clean)) return 'original'
  return clean.replace(/\.[a-z0-9]+$/i, '')
}

// /content/dam/brand/hero.png/_jcr_content/renditions/cq5dam.web.1280.1280.jpeg
//   -> { damPath: '/content/dam/brand/hero.png', rendition: 'cq5dam.web.1280.1280.jpeg',
//        renditionLabel: 'web 1280×1280', assetName: 'hero.png' }
export function parseDamPath(url) {
  const empty = {
    damPath: null,
    rendition: null,
    renditionLabel: null,
    assetName: null,
  }
  if (!url) return empty

  let pathname
  try {
    pathname = new URL(url, 'https://example.invalid/').pathname
  } catch {
    return empty
  }

  const start = pathname.indexOf(DAM_START)
  if (start === -1) return empty

  let rest = pathname.slice(start)
  let rendition = null

  for (const marker of RENDITION_MARKERS) {
    const index = rest.indexOf(marker)
    if (index === -1) continue
    rendition = rest.slice(index + marker.length)
    rest = rest.slice(0, index)
    break
  }

  const damPath = rest.replace(/\/+$/, '')
  const segments = damPath.split('/')
  return {
    damPath,
    rendition,
    renditionLabel: rendition ? labelRendition(rendition) : null,
    assetName: decodeURIComponent(segments[segments.length - 1] ?? ''),
  }
}

// Splits a srcset string into `{url, descriptor}` pairs. Commas inside data
// URIs are not handled specially, matching the browser syntax we care about.
export function parseSrcsetCandidates(srcset) {
  if (!srcset) return []
  return srcset
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((entry) => {
      const [url, descriptor = ''] = entry.split(/\s+/)
      return { url, descriptor }
    })
    .filter((candidate) => candidate.url)
}

export function countSrcsetCandidates(srcset) {
  return parseSrcsetCandidates(srcset).length
}

function elementLabel(el) {
  const tag = (el.tagName ?? 'element').toLowerCase()
  const id = el.id ? `#${el.id}` : ''
  const raw =
    typeof el.className === 'string'
      ? el.className
      : (el.getAttribute?.('class') ?? '')
  const className = raw.trim().split(/\s+/)[0]
  const cls = className ? `.${className}` : ''
  return `${tag}${id}${cls}`
}

// Resource timing gives the transferred bytes for same-origin (and CORS
// enabled) assets without an extra request. Cross-origin timings are opaque.
function lookupBytes(url) {
  if (!url) return null
  try {
    const entries = performance.getEntriesByName(url)
    const last = entries[entries.length - 1]
    const bytes = last?.decodedBodySize || last?.transferSize
    return bytes > 0 ? bytes : null
  } catch {
    return null
  }
}

// A `<source media>` is only eligible when its query matches the page viewport.
// `null` means we could not evaluate it (no matchMedia in a test or sandbox).
function mediaQueryMatches(media, root) {
  if (!media) return null
  const view = root?.ownerDocument?.defaultView
  if (typeof view?.matchMedia !== 'function') return null
  try {
    return view.matchMedia(media).matches
  } catch {
    return null
  }
}

function readSources(root) {
  const list = root?.querySelectorAll?.('source')
  if (!list) return []
  return Array.from(list)
    .map((source) => {
      const media = source.getAttribute('media') ?? ''
      return {
        src: source.getAttribute('src') ?? '',
        srcset: source.getAttribute('srcset') ?? '',
        media,
        sizes: source.getAttribute('sizes') ?? '',
        type: source.getAttribute('type') ?? '',
        matchesMedia: mediaQueryMatches(media, root),
      }
    })
    .filter((entry) => entry.src || entry.srcset)
}

const IMAGE_EXTENSIONS = new Set([
  'svg',
  'png',
  'jpg',
  'jpeg',
  'gif',
  'webp',
  'avif',
  'bmp',
  'ico',
  'apng',
  'jxl',
])
const VIDEO_EXTENSIONS = new Set(['mp4', 'webm', 'ogv', 'mov', 'm4v'])
const AUDIO_EXTENSIONS = new Set([
  'mp3',
  'wav',
  'ogg',
  'oga',
  'm4a',
  'aac',
  'flac',
  'opus',
])

const SVG_MARKUP_LIMIT = 200_000
const SVG_PREVIEW_LIMIT = 60_000

export function kindForMedia(url, type = '') {
  if (/^image\//i.test(type)) return 'image'
  if (/^video\//i.test(type)) return 'video'
  if (/^audio\//i.test(type)) return 'audio'

  const extension = formatFromUrl(url)
  if (!extension) return null
  if (IMAGE_EXTENSIONS.has(extension)) return 'image'
  if (VIDEO_EXTENSIONS.has(extension)) return 'video'
  if (AUDIO_EXTENSIONS.has(extension)) return 'audio'
  return null
}

function serializeSvg(el) {
  try {
    // Serialize a detached copy: page layout CSS such as `position: fixed`
    // would otherwise shift the artwork inside the data-URI image.
    const clone = typeof el.cloneNode === 'function' ? el.cloneNode(true) : el
    clone.removeAttribute?.('style')

    const box = el.viewBox?.baseVal
    const width = clone.getAttribute?.('width')
    const height = clone.getAttribute?.('height')
    if (box?.width && box?.height) {
      if (!width || width.includes('%')) {
        clone.setAttribute?.('width', String(box.width))
      }
      if (!height || height.includes('%')) {
        clone.setAttribute?.('height', String(box.height))
      }
    }

    let markup = new XMLSerializer().serializeToString(clone)
    if (!markup) return null
    // Some serializers omit the namespace; without it the data-URI preview
    // renders as an empty box.
    if (!/^<svg[^>]*\sxmlns=/i.test(markup)) {
      markup = markup.replace(
        /^<svg/i,
        '<svg xmlns="http://www.w3.org/2000/svg"',
      )
    }
    return markup.length > SVG_MARKUP_LIMIT
      ? markup.slice(0, SVG_MARKUP_LIMIT)
      : markup
  } catch {
    return null
  }
}

export function readInlineSvgRecord(el) {
  const rect = el.getBoundingClientRect?.() ?? { width: 0, height: 0 }
  const box = el.viewBox?.baseVal
  const viewBox =
    box && (box.width || box.height)
      ? { x: box.x, y: box.y, width: box.width, height: box.height }
      : null
  const title =
    el.querySelector?.('title')?.textContent?.trim() ||
    el.getAttribute?.('aria-label')?.trim() ||
    ''
  const useRefs = Array.from(el.querySelectorAll?.('use') ?? [])
    .map((node) => node.getAttribute('href') || node.getAttribute('xlink:href'))
    .filter(Boolean)

  return {
    kind: 'svg',
    tag: 'SVG',
    base: el.ownerDocument?.baseURI ?? 'https://example.invalid/',
    label: elementLabel(el),
    title,
    alt: title,
    url: '',
    inline: true,
    renderedWidth: rect.width,
    renderedHeight: rect.height,
    naturalWidth: viewBox ? Math.round(viewBox.width) : 0,
    naturalHeight: viewBox ? Math.round(viewBox.height) : 0,
    viewBox,
    markup: serializeSvg(el),
    useRefs: [...new Set(useRefs)],
    complete: true,
    sources: [],
    bytes: null,
  }
}

export function readAudioRecord(el, { bytes = true } = {}) {
  const base = el.ownerDocument?.baseURI ?? 'https://example.invalid/'
  const rect = el.getBoundingClientRect?.() ?? { width: 0, height: 0 }
  const src = el.getAttribute?.('src') ?? ''
  const currentSrc = el.currentSrc || ''

  return {
    kind: 'audio',
    tag: 'AUDIO',
    base,
    label: elementLabel(el),
    alt: el.getAttribute?.('title') ?? '',
    src,
    currentSrc,
    renderedWidth: rect.width,
    renderedHeight: rect.height,
    naturalWidth: 0,
    naturalHeight: 0,
    duration: Number.isFinite(el.duration) ? el.duration : null,
    muted: Boolean(el.muted || el.hasAttribute?.('muted')),
    loop: Boolean(el.loop || el.hasAttribute?.('loop')),
    controls: Boolean(el.controls || el.hasAttribute?.('controls')),
    autoplay: Boolean(el.autoplay || el.hasAttribute?.('autoplay')),
    sources: readSources(el),
    complete: true,
    poster: '',
    bytes: bytes ? lookupBytes(currentSrc || absolutize(src, base)) : null,
  }
}

// <object data="…"> and <embed src="…"> load the same assets as <img>, but
// with a MIME type instead of srcset.
export function readObjectRecord(el, { bytes = true } = {}) {
  const base = el.ownerDocument?.baseURI ?? 'https://example.invalid/'
  const url = absolutize(
    el.getAttribute?.('data') || el.getAttribute?.('src') || '',
    base,
  )
  if (!url) return null

  const type = el.getAttribute?.('type') ?? ''
  const kind = kindForMedia(url, type)
  if (!kind) return null

  const rect = el.getBoundingClientRect?.() ?? { width: 0, height: 0 }
  return {
    kind,
    tag: (el.tagName ?? '').toUpperCase(),
    base,
    label: elementLabel(el),
    alt: el.getAttribute?.('title') ?? '',
    src: url,
    currentSrc: url,
    renderedWidth: rect.width,
    renderedHeight: rect.height,
    naturalWidth: 0,
    naturalHeight: 0,
    complete: true,
    sources: [],
    poster: '',
    duration: null,
    muted: false,
    loop: false,
    controls: false,
    autoplay: false,
    bytes: bytes ? lookupBytes(url) : null,
  }
}

// Turns a live element into a plain record. Keep the record serializable:
// the panel receives these over chrome.runtime messaging.
export function readMediaRecord(el, { bytes = true } = {}) {
  const tag = (el.tagName ?? '').toUpperCase()

  if (tag === 'SVG') return readInlineSvgRecord(el)
  if (tag === 'AUDIO') return readAudioRecord(el, { bytes })
  if (tag === 'OBJECT' || tag === 'EMBED') return readObjectRecord(el, { bytes })
  const base = el.ownerDocument?.baseURI ?? 'https://example.invalid/'
  const rect = el.getBoundingClientRect?.() ?? { width: 0, height: 0 }
  const record = {
    kind: tag === 'VIDEO' ? 'video' : 'image',
    tag,
    base,
    label: elementLabel(el),
    alt: el.getAttribute?.('alt') ?? '',
    loading: el.getAttribute?.('loading') ?? '',
    fetchPriority: el.getAttribute?.('fetchpriority') ?? '',
    renderedWidth: rect.width,
    renderedHeight: rect.height,
    bytes: null,
  }

  if (tag === 'VIDEO') {
    const poster = el.getAttribute?.('poster')
    Object.assign(record, {
      src: el.getAttribute?.('src') ?? '',
      currentSrc: el.currentSrc ?? '',
      poster: poster ? absolutize(poster, base) : '',
      duration: Number.isFinite(el.duration) ? el.duration : null,
      muted: Boolean(el.muted || el.hasAttribute?.('muted')),
      loop: Boolean(el.loop || el.hasAttribute?.('loop')),
      controls: Boolean(el.controls || el.hasAttribute?.('controls')),
      autoplay: Boolean(el.autoplay || el.hasAttribute?.('autoplay')),
      naturalWidth: el.videoWidth || 0,
      naturalHeight: el.videoHeight || 0,
      srcset: '',
      sources: readSources(el),
    })
  } else {
    const picture = el.closest?.('picture') ?? null
    Object.assign(record, {
      src: el.getAttribute?.('src') ?? '',
      currentSrc: el.currentSrc ?? '',
      srcset: el.getAttribute?.('srcset') ?? '',
      sizes: el.getAttribute?.('sizes') ?? '',
      lazySrc:
        el.getAttribute?.('data-src') ?? el.getAttribute?.('data-srcset') ?? '',
      inPicture: Boolean(picture),
      pictureSources: picture ? readSources(picture) : [],
      // `complete` is false while a lazy image is still waiting to load.
      complete: el.complete !== false,
      naturalWidth: el.naturalWidth || 0,
      naturalHeight: el.naturalHeight || 0,
      poster: '',
      sources: [],
    })
  }

  if (bytes) {
    const firstCandidate = (
      record.srcset ||
      record.pictureSources?.[0]?.srcset ||
      record.sources?.[0]?.srcset ||
      ''
    )
      .split(',')[0]
      ?.trim()
      .split(/\s+/)[0]
    const declaredSrc =
      record.pictureSources?.[0]?.src || record.sources?.[0]?.src || ''
    record.bytes = lookupBytes(
      record.currentSrc ||
        absolutize(record.src, record.base) ||
        absolutize(declaredSrc, record.base) ||
        absolutize(firstCandidate, record.base),
    )
  }

  return record
}

// CSS background images have no element attributes to read, so the caller
// hands us the element and we ask the computed style.
export function readBackgroundRecord(el, { bytes = true } = {}) {
  const doc = el.ownerDocument
  const style = doc?.defaultView?.getComputedStyle?.(el)
  const background = style?.backgroundImage ?? ''
  const match = /url\((['"]?)(.*?)\1\)/.exec(background)
  if (!match || !match[2]) return null

  const base = doc?.baseURI ?? 'https://example.invalid/'
  const url = absolutize(match[2], base)
  const rect = el.getBoundingClientRect?.() ?? { width: 0, height: 0 }

  return {
    kind: 'background',
    tag: (el.tagName ?? '').toUpperCase(),
    base,
    label: elementLabel(el),
    url,
    alt: '',
    loading: '',
    fetchPriority: '',
    renderedWidth: rect.width,
    renderedHeight: rect.height,
    naturalWidth: 0,
    naturalHeight: 0,
    complete: true,
    sources: [],
    bytes: bytes ? lookupBytes(url) : null,
  }
}

export function describeMedia(record = {}) {
  const base = record.base || 'https://example.invalid/'
  const kind = record.kind || 'image'
  const natural = {
    width: number(record.naturalWidth),
    height: number(record.naturalHeight),
  }
  const rendered = {
    width: Math.round(number(record.renderedWidth)),
    height: Math.round(number(record.renderedHeight)),
  }

  const loaded = absolutize(
    record.currentSrc || record.src || record.url || '',
    base,
  )
  const lazy = absolutize(record.lazySrc || '', base)
  // <img> records keep <picture> sources under pictureSources; video/audio use
  // sources. Prefer whichever actually has entries.
  const rawSources =
    Array.isArray(record.sources) && record.sources.length > 0
      ? record.sources
      : Array.isArray(record.pictureSources)
        ? record.pictureSources
        : []

  // Annotate declared candidates with absolute URLs and mark the one the
  // browser resolved into `currentSrc`, so the pane can point at the winning
  // <source> or srcset entry instead of just counting them.
  const sources = rawSources.map((source) => {
    const src = absolutize(source.src || '', base)
    const candidates = parseSrcsetCandidates(source.srcset).map((candidate) => {
      const candidateUrl = absolutize(candidate.url, base)
      return {
        url: candidateUrl,
        descriptor: candidate.descriptor,
        selected: Boolean(loaded) && candidateUrl === loaded,
      }
    })
    return {
      ...source,
      src,
      candidates,
      selected: Boolean(loaded) && (src === loaded || candidates.some((c) => c.selected)),
    }
  })

  const srcsetCandidates = parseSrcsetCandidates(record.srcset).map((candidate) => {
    const candidateUrl = absolutize(candidate.url, base)
    return {
      url: candidateUrl,
      descriptor: candidate.descriptor,
      selected: Boolean(loaded) && candidateUrl === loaded,
    }
  })

  // Nothing loaded (lazy image out of view, preload=none video): point at the
  // first candidate the page declares instead of dropping the row. Sources a
  // media query rules out are skipped; the img's own srcset is the last resort.
  function declaredCandidate() {
    for (const source of sources) {
      if (source.matchesMedia === false) continue
      if (source.src) return { url: source.src, from: 'source' }
      const candidate = source.candidates.find((entry) => entry.url)
      if (candidate) return { url: candidate.url, from: 'source' }
    }
    const own = srcsetCandidates.find((entry) => entry.url)
    return own ? { url: own.url, from: 'srcset' } : null
  }

  // AEM's lazy loader swaps a tiny data-URI placeholder into `src` and keeps
  // the real asset in `data-src`. Show the real target and flag the state.
  let url = loaded
  let placeholder = false
  let resolvedFrom = record.currentSrc
    ? 'currentSrc'
    : record.src || record.url
      ? 'src'
      : null
  const dataUri = /^data:/i.test(loaded)
  if (lazy && (dataUri || !loaded)) {
    url = lazy
    placeholder = true
    resolvedFrom = 'data-src'
  } else if (!url) {
    const declared = declaredCandidate()
    if (declared) {
      url = declared.url
      resolvedFrom = declared.from
    }
  }

  const format =
    kind === 'svg'
      ? 'svg'
      : formatFromUrl(url) || formatFromUrl(record.poster) || null
  const dam = parseDamPath(url)
  const broken =
    kind === 'image' &&
    record.complete === true &&
    natural.width === 0 &&
    natural.height === 0 &&
    Boolean(url)

  const flags = {
    broken,
    pending: kind === 'image' && record.complete === false,
    tracker: natural.width > 0 && natural.width <= 2 && natural.height <= 2,
    placeholder,
    // The shown URL is a declared candidate, not something the page fetched.
    fallback: resolvedFrom === 'source' || resolvedFrom === 'srcset',
    hidden: rendered.width === 0 || rendered.height === 0,
    tiny: rendered.width > 0 && rendered.width < 24 && rendered.height < 24,
    scaledUp: natural.width > 0 && rendered.width > natural.width * 1.05,
    hasSources:
      countSrcsetCandidates(record.srcset) > 0 ||
      sources.length > 0 ||
      Boolean(record.inPicture),
    background: kind === 'background',
    inline: kind === 'svg',
  }

  let fileName = null
  if (url && !/^data:/i.test(url)) {
    try {
      const pathname = new URL(url).pathname
      fileName = decodeURIComponent(pathname.split('/').pop() ?? '') || null
    } catch {
      fileName = null
    }
  }

  let previewUrl = null
  const markup = record.markup ?? null
  if (kind === 'svg' && markup && markup.length <= SVG_PREVIEW_LIMIT) {
    previewUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`
  }

  return {
    kind,
    tag: record.tag ?? '',
    label: record.label ?? '',
    url,
    format,
    fileName,
    alt: record.alt ?? '',
    loading: record.loading ?? '',
    fetchPriority: record.fetchPriority ?? '',
    natural,
    rendered,
    bytes: number(record.bytes) || null,
    poster: record.poster ?? '',
    duration: Number.isFinite(record.duration) ? record.duration : null,
    muted: Boolean(record.muted),
    loop: Boolean(record.loop),
    controls: Boolean(record.controls),
    autoplay: Boolean(record.autoplay),
    srcset: record.srcset ?? '',
    sizes: record.sizes ?? '',
    sources,
    srcsetCandidates,
    resolvedFrom,
    inPicture: Boolean(record.inPicture),
    damPath: dam.damPath,
    rendition: dam.rendition,
    renditionLabel: dam.renditionLabel,
    assetName: dam.assetName,
    inline: kind === 'svg',
    markup,
    previewUrl,
    viewBox: record.viewBox ?? null,
    useRefs: Array.isArray(record.useRefs) ? record.useRefs : [],
    flags,
  }
}

export function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return null
  const units = ['B', 'KB', 'MB', 'GB']
  let value = bytes
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit += 1
  }
  const rounded = value >= 10 || unit === 0 ? Math.round(value) : value.toFixed(1)
  return `${rounded} ${units[unit]}`
}

export function formatDuration(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return null
  const total = Math.round(seconds)
  const minutes = Math.floor(total / 60)
  const rest = total % 60
  return `${minutes}:${String(rest).padStart(2, '0')}`
}

export function formatSize({ width, height }) {
  if (!width && !height) return '—'
  return `${Math.round(width)} × ${Math.round(height)}`
}

/**
 * Places the preview card next to its anchor: right, then left, then clamped
 * into the viewport. All rectangles are viewport coordinates.
 */
export function positionCard({
  anchor,
  card,
  viewport,
  gap = 16,
  margin = 12,
}) {
  const fitsRight = anchor.left + anchor.width + gap + card.width <= viewport.width
  const fitsLeft = anchor.left - gap - card.width >= 0

  let side = 'right'
  let left = anchor.left + anchor.width + gap

  if (!fitsRight && fitsLeft) {
    side = 'left'
    left = anchor.left - gap - card.width
  }

  left = clamp(left, margin, Math.max(margin, viewport.width - card.width - margin))

  let top = anchor.top + (anchor.height - card.height) / 2
  top = clamp(
    top,
    margin,
    Math.max(margin, viewport.height - card.height - margin),
  )

  return { left: Math.round(left), top: Math.round(top), side }
}

// Only author-style hosts get an Assets console link; publish domains do not
// have one.
export function assetsConsoleUrl(url, damPath) {
  if (!url || !damPath) return null
  let parsed
  try {
    parsed = new URL(url)
  } catch {
    return null
  }
  const isAuthor =
    /^author[-.]/i.test(parsed.hostname) ||
    parsed.port === '4502' ||
    parsed.port === '4503'
  if (!isAuthor) return null
  return `${parsed.origin}/assets.html${damPath}`
}
