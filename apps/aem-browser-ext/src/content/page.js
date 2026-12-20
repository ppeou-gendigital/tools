import { crawlDocument } from '../lib/media/crawl.js'
import { describeMedia, readMediaRecord } from '../lib/media/preview.js'
import { createPreviewCard } from './card.js'

const HOVER_DELAY = 350
const HIDE_GRACE = 160
const FLASH_MS = 1400

let hoverTimer = 0
let hideTimer = 0
let candidate = null
let visible = false
let lastCrawl = null
let pointer = { x: 0, y: 0 }
let pinnedId = null
let highlightBox = null

// Lets support (and the page console) confirm the content script is attached:
//   document.documentElement.dataset.aemJumpMedia   -> "1"
try {
  document.documentElement.dataset.aemJumpMedia = '1'
} catch {
  // XML or sandboxed documents can reject the attribute; nothing depends on it.
}

const frameToken =
  globalThis.crypto?.randomUUID?.() ??
  `frame-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`

const card = createPreviewCard({
  onHoverChange(hovering) {
    if (hovering) {
      clearTimeout(hideTimer)
      return
    }
    // Pointer left the card without landing on another media element.
    if (visible && !candidate) scheduleHide()
  },
})


function eventElement(event) {
  const path = event.composedPath?.()
  if (path && path.length > 0 && path[0] instanceof Element) return path[0]
  return event.target instanceof Element ? event.target : null
}

function resolveMediaElement(target) {
  if (!(target instanceof Element)) return null
  const el = target.closest('img, picture, video, audio, object, embed')
  if (el) {
    if (el.tagName === 'PICTURE') return el.querySelector('img') ?? null
    return el
  }
  // Walk out of nested <svg> wrappers so the outermost drawing is previewed.
  let svg = target.closest('svg')
  while (svg?.parentElement?.closest?.('svg')) {
    svg = svg.parentElement.closest('svg')
  }
  return svg ?? null
}

// Content often sits on top of the artwork (hero text over a background
// <picture>), so the element under the pointer is not the media itself. Look
// through the hit-test stack for large media behind the overlay.
function mediaUnderPoint(x, y) {
  if (typeof document.elementsFromPoint !== 'function') return null
  for (const node of document.elementsFromPoint(x, y)) {
    if (card.containsTarget(node)) return null
    const media = resolveMediaElement(node)
    if (!media) continue
    const rect = media.getBoundingClientRect()
    if (rect.width < 240 || rect.height < 160) continue
    return media
  }
  return null
}

function showCard(el, { force = false } = {}) {
  if (!el?.isConnected) return
  const rect = el.getBoundingClientRect()
  if (rect.width < 2 || rect.height < 2) return

  const record = readMediaRecord(el)
  if (!record) return
  const media = describeMedia(record)
  if (!media.url && !media.markup && media.kind !== 'svg') return
  if (media.flags.tracker) return
  // Icons and spacers are noise; hold Alt to force them.
  if (media.flags.tiny && !force) return

  card.show(media, el)
  visible = true
}

function hideCard() {
  clearTimeout(hoverTimer)
  clearTimeout(hideTimer)
  if (!visible) return
  card.hide()
  visible = false
  candidate = null
}

function elementById(id) {
  const [token, indexText] = String(id ?? '').split(':')
  if (token !== frameToken) return null
  const index = Number(indexText)
  if (!Number.isInteger(index)) return null
  if (!lastCrawl || !lastCrawl.elements[index]) {
    lastCrawl = crawlDocument(document)
  }
  const el = lastCrawl.elements[index]
  return el?.isConnected ? el : null
}

// Draws the pointer box the popup list controls. Returns whether the element
// is currently inside the viewport.
function placeHighlight(el) {
  if (!el) return false
  const rect = el.getBoundingClientRect()
  const inView =
    rect.bottom > 0 &&
    rect.right > 0 &&
    rect.top < window.innerHeight &&
    rect.left < window.innerWidth

  if (!highlightBox) {
    highlightBox = document.createElement('div')
    highlightBox.setAttribute('aria-hidden', 'true')
    highlightBox.style.cssText = [
      'position:fixed',
      'pointer-events:none',
      'z-index:2147483645',
      'border:2px solid #f97316',
      'border-radius:4px',
      'box-shadow:0 0 0 3px rgba(249,115,22,0.25)',
      'transition:opacity 120ms ease',
    ].join(';')
    document.documentElement.appendChild(highlightBox)
  }

  highlightBox.hidden = !inView
  if (!inView) return false

  highlightBox.style.left = `${rect.left}px`
  highlightBox.style.top = `${rect.top}px`
  highlightBox.style.width = `${rect.width}px`
  highlightBox.style.height = `${rect.height}px`
  return true
}

function clearHighlight() {
  pinnedId = null
  highlightBox?.remove()
  highlightBox = null
  if (visible) {
    card.hide()
    visible = false
  }
}

function highlightById(id, on) {
  if (!on) {
    clearHighlight()
    return true
  }

  const el = elementById(id)
  if (!el) return false

  pinnedId = id
  if (!placeHighlight(el)) {
    if (visible) {
      card.hide()
      visible = false
    }
    return true
  }

  const record = readMediaRecord(el)
  if (!record) return true
  card.show(describeMedia(record), el)
  visible = true
  return true
}

// While a popup row is pinned, scrolling follows the element instead of
// dismissing the card.
function onViewportChange() {
  if (!pinnedId) {
    hideCard()
    return
  }

  const el = elementById(pinnedId)
  if (!el) {
    clearHighlight()
    return
  }

  if (!placeHighlight(el)) {
    if (visible) {
      card.hide()
      visible = false
    }
    return
  }

  if (visible) {
    card.moveTo(el)
    return
  }

  const record = readMediaRecord(el)
  if (!record) return
  card.show(describeMedia(record), el)
  visible = true
}

function scheduleHide() {
  clearTimeout(hideTimer)
  hideTimer = window.setTimeout(() => {
    if (card.isHovered()) return
    hideCard()
  }, HIDE_GRACE)
}

function onPointerOver(event) {
  if (pinnedId) clearHighlight()
  if (event.pointerType && event.pointerType !== 'mouse') return
  if (card.containsEvent(event)) {
    clearTimeout(hideTimer)
    return
  }

  clearTimeout(hideTimer)
  const direct = resolveMediaElement(eventElement(event))
  if (direct && direct === candidate) return

  candidate = direct
  pointer = { x: event.clientX, y: event.clientY }
  clearTimeout(hoverTimer)

  const instant = Boolean(event.altKey)
  hoverTimer = window.setTimeout(
    () => {
      const el = direct ?? mediaUnderPoint(pointer.x, pointer.y)
      if (!el) return
      candidate = el
      showCard(el, { force: instant })
    },
    instant ? 0 : HOVER_DELAY,
  )
}

function onPointerOut(event) {
  if (card.containsEvent(event)) return
  const related = event.relatedTarget
  if (candidate && related instanceof Node && candidate.contains(related)) {
    return
  }
  clearTimeout(hoverTimer)
  candidate = null
  if (visible) scheduleHide()
}

function onPointerDown(event) {
  if (card.containsEvent(event)) return
  if (pinnedId) {
    clearHighlight()
    return
  }
  hideCard()
}

function onKeyDown(event) {
  if (event.key === 'Escape') {
    hideCard()
    return
  }
  // Alt pressed while already hovering: skip the remaining delay.
  if (event.key === 'Alt' && !event.repeat && !visible) {
    const el = candidate ?? mediaUnderPoint(pointer.x, pointer.y)
    if (!el) return
    clearTimeout(hoverTimer)
    candidate = el
    showCard(el, { force: true })
  }
}

document.addEventListener('pointerover', onPointerOver, true)
document.addEventListener(
  'pointermove',
  (event) => {
    pointer = { x: event.clientX, y: event.clientY }
  },
  { capture: true, passive: true },
)
document.addEventListener('pointerout', onPointerOut, true)
document.addEventListener('pointerdown', onPointerDown, true)
document.addEventListener('dragstart', hideCard, true)
document.addEventListener('keydown', onKeyDown, true)
window.addEventListener('scroll', onViewportChange, {
  capture: true,
  passive: true,
})
window.addEventListener('wheel', onViewportChange, { passive: true })
window.addEventListener('resize', onViewportChange)

function collect(includeBackgrounds = true) {
  const result = crawlDocument(document, { includeBackgrounds })
  lastCrawl = result
  return result.items.map(({ markup, ...item }) => ({
    ...item,
    id: `${frameToken}:${item.elementIndex}`,
  }))
}

function flashElement(el) {
  const rect = el.getBoundingClientRect()
  const box = document.createElement('div')
  box.setAttribute('aria-hidden', 'true')
  box.style.cssText = [
    'position:fixed',
    'pointer-events:none',
    'z-index:2147483646',
    'border:2px solid #f97316',
    'border-radius:4px',
    'box-shadow:0 0 0 3px rgba(249,115,22,0.28)',
    `left:${rect.left}px`,
    `top:${rect.top}px`,
    `width:${rect.width}px`,
    `height:${rect.height}px`,
    'transition:opacity 250ms ease',
  ].join(';')
  document.documentElement.appendChild(box)
  window.setTimeout(() => {
    box.style.opacity = '0'
  }, FLASH_MS - 350)
  window.setTimeout(() => box.remove(), FLASH_MS)
}

function revealById(id) {
  const el = elementById(id)
  if (!el) return false
  el.scrollIntoView({ block: 'center', inline: 'center' })
  flashElement(el)
  return true
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === 'media:collect') {
    const items = collect(message.includeBackgrounds !== false)
    try {
      const sending = chrome.runtime.sendMessage({
        type: 'media:report',
        frameToken,
        frameUrl: location.href,
        items,
      })
      sending?.catch?.(() => {})
    } catch {
      // The worker may be restarting; the panel can ask again.
    }
    sendResponse({ ok: true, count: items.length })
    return true
  }

  if (message?.type === 'media:reveal') {
    sendResponse({ ok: true, found: revealById(message.id) })
    return true
  }

  if (message?.type === 'media:highlight') {
    sendResponse({
      ok: true,
      found: highlightById(message.id, message.on !== false),
    })
    return true
  }

  return undefined
})
