import {
  describeMedia,
  readBackgroundRecord,
  readMediaRecord,
} from './preview.js'

export const MAX_MEDIA = 4000
export const MAX_BACKGROUND_SCAN = 6000
const MIN_BACKGROUND_SIDE = 24

/**
 * Walks a document and returns every media element as a plain descriptor.
 * `elements[i]` is the DOM node for `items[i].elementIndex`, which the content
 * script keeps so the panel can reveal a row in the page.
 */
export function crawlDocument(
  doc = document,
  { includeBackgrounds = true, max = MAX_MEDIA } = {},
) {
  const items = []
  const elements = []
  const seen = new Map()

  function add(el, descriptor) {
    if (!descriptor.url && !descriptor.markup && descriptor.kind !== 'svg') {
      return
    }
    const key =
      descriptor.kind === 'svg'
        ? `svg|${descriptor.markup ?? descriptor.label}`
        : `${descriptor.kind}|${descriptor.url}`
    const existing = seen.get(key)
    if (existing != null) {
      items[existing].count += 1
      return
    }
    // Offscreen rows can't draw a pointer in the viewport; the popup shows a
    // badge so hovering them doesn't feel broken.
    const view = doc.defaultView
    let inView = true
    if (view) {
      const rect = el.getBoundingClientRect()
      inView =
        rect.bottom > 0 &&
        rect.right > 0 &&
        rect.top < view.innerHeight &&
        rect.left < view.innerWidth
    }

    seen.set(key, items.length)
    items.push({
      ...descriptor,
      elementIndex: elements.length,
      count: 1,
      inView,
    })
    elements.push(el)
  }

  for (const el of doc.querySelectorAll(
    'img, video, audio, object, embed, svg',
  )) {
    if (items.length >= max) break
    // Nested <svg> elements belong to their outermost one.
    if (
      (el.tagName === 'svg' || el.tagName === 'SVG') &&
      el.parentElement?.closest?.('svg')
    ) {
      continue
    }
    const isSvg = el.tagName === 'svg' || el.tagName === 'SVG'
    // Icon sprites are almost always small and would bury real artwork.
    if (isSvg) {
      const rect = el.getBoundingClientRect()
      if (rect.width < 32 || rect.height < 32) continue
    }
    const record = readMediaRecord(el)
    if (!record) continue
    add(el, describeMedia(record))
  }

  // Backgrounds have no attribute to read, so every candidate needs a layout
  // read and a computed style lookup. Keep it bounded and skip tiny icons.
  if (includeBackgrounds) {
    let scanned = 0
    for (const el of doc.querySelectorAll('*')) {
      if (items.length >= max || scanned >= MAX_BACKGROUND_SCAN) break
      scanned += 1
      // Only HTML elements can own a CSS background; skip SVG internals and
      // the media elements already collected above.
      const htmlNamespace = 'http://www.w3.org/1999/xhtml'
      if (el.namespaceURI && el.namespaceURI !== htmlNamespace) continue
      const tag = el.tagName
      if (
        tag === 'IMG' ||
        tag === 'VIDEO' ||
        tag === 'AUDIO' ||
        tag === 'OBJECT' ||
        tag === 'EMBED' ||
        tag === 'SOURCE' ||
        tag === 'SCRIPT' ||
        tag === 'STYLE' ||
        tag === 'LINK'
      ) {
        continue
      }
      const rect = el.getBoundingClientRect()
      if (rect.width < MIN_BACKGROUND_SIDE || rect.height < MIN_BACKGROUND_SIDE) {
        continue
      }
      const record = readBackgroundRecord(el)
      if (!record) continue
      add(el, describeMedia(record))
    }
  }

  return { items, elements }
}
