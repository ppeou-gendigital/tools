import { crawlDocument } from '../lib/media/crawl.js'
import { describeMedia, readMediaRecord } from '../lib/media/preview.js'
import { ext } from '../lib/webext.js'
import { createPreviewCard } from './card.js'

const FLASH_MS = 1400

let lastCrawl = null
let pinnedId = null
let highlightBox = null
let visible = false
// The popup carries its own preview pane, so it asks for the outline only.
// The card stays available to callers that do not pass `card: false`.
let cardEnabled = true

// Lets support (and the page console) confirm the content script is attached:
//   document.documentElement.dataset.opsMedia   -> "1"
try {
  document.documentElement.dataset.opsMedia = '1'
} catch {
  // XML or sandboxed documents can reject the attribute; nothing depends on it.
}

const frameToken =
  globalThis.crypto?.randomUUID?.() ??
  `frame-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`

// The page never reacts to hovering media itself. Previews are driven by the
// popup's Media list (`media:highlight`), so the card only exists while a row
// points at an element.
const card = createPreviewCard()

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

function highlightById(id, on, showCard = true) {
  cardEnabled = showCard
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

  if (!showCard) {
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
  if (!pinnedId) return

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

  if (!cardEnabled) {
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

function collect(includeBackgrounds = true) {
  const result = crawlDocument(document, { includeBackgrounds })
  lastCrawl = result
  return result.items.map(({ markup, ...item }) => ({
    ...item,
    id: `${frameToken}:${item.elementIndex}`,
  }))
}

// Clicking the page releases a pinned row; scrolling keeps it pinned.
document.addEventListener(
  'pointerdown',
  (event) => {
    if (card.containsEvent(event)) return
    if (pinnedId) clearHighlight()
  },
  true,
)
document.addEventListener(
  'keydown',
  (event) => {
    if (event.key === 'Escape' && pinnedId) clearHighlight()
  },
  true,
)
window.addEventListener('scroll', onViewportChange, {
  capture: true,
  passive: true,
})
window.addEventListener('wheel', onViewportChange, { passive: true })
window.addEventListener('resize', onViewportChange)

ext.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === 'media:ping') {
    sendResponse({ ok: true })
    return true
  }

  if (message?.type === 'media:collect') {
    const items = collect(message.includeBackgrounds !== false)
    try {
      const sending = ext.runtime.sendMessage({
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
      found: highlightById(
        message.id,
        message.on !== false,
        message.card !== false,
      ),
    })
    return true
  }

  return undefined
})
