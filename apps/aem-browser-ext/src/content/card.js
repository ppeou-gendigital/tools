import {
  assetsConsoleUrl,
  countSrcsetCandidates,
  formatBytes,
  formatDuration,
  formatSize,
  positionCard,
} from '../lib/media/preview.js'

const HOST_ID = 'aemj-media-preview-host'

const CARD_CSS = `
  :host {
    all: initial;
    position: fixed;
    top: 0;
    left: 0;
    z-index: 2147483647;
    display: block;
    pointer-events: none;
  }

  .card {
    pointer-events: auto;
    box-sizing: border-box;
    width: 340px;
    max-width: min(92vw, 420px);
    border-radius: 10px;
    overflow: hidden;
    background: #1f2125;
    color: #e8eaed;
    border: 1px solid rgba(255, 255, 255, 0.14);
    box-shadow: 0 14px 36px rgba(0, 0, 0, 0.45);
    font: 12px/1.4 system-ui, -apple-system, "Segoe UI", sans-serif;
    text-align: left;
  }

  @media (prefers-color-scheme: light) {
    .card {
      background: #ffffff;
      color: #202124;
      border-color: rgba(0, 0, 0, 0.12);
      box-shadow: 0 14px 36px rgba(0, 0, 0, 0.18);
    }
  }

  .preview {
    position: relative;
    display: grid;
    place-items: center;
    min-height: 56px;
    max-height: 220px;
    background-color: #2b2e33;
    background-image:
      linear-gradient(45deg, rgba(255, 255, 255, 0.06) 25%, transparent 25%),
      linear-gradient(-45deg, rgba(255, 255, 255, 0.06) 25%, transparent 25%),
      linear-gradient(45deg, transparent 75%, rgba(255, 255, 255, 0.06) 75%),
      linear-gradient(-45deg, transparent 75%, rgba(255, 255, 255, 0.06) 75%);
    background-size: 16px 16px;
    background-position: 0 0, 0 8px, 8px -8px, -8px 0;
  }

  .thumb {
    display: block;
    max-width: 100%;
    max-height: 220px;
    object-fit: contain;
  }

  .thumb[hidden],
  .empty[hidden],
  audio[hidden],
  button[hidden] {
    display: none;
  }

  .preview.no-checker {
    background-image: none;
    background-color: transparent;
  }

  audio {
    width: calc(100% - 24px);
    margin: 12px;
  }

  .empty {
    padding: 20px 12px;
    color: #9aa0a6;
    font-size: 11px;
  }

  .kind {
    position: absolute;
    top: 6px;
    left: 6px;
    padding: 1px 6px;
    border-radius: 4px;
    background: rgba(0, 0, 0, 0.6);
    color: #ffffff;
    font-size: 10px;
    letter-spacing: 0.03em;
    text-transform: uppercase;
  }

  .body {
    padding: 8px 10px 10px;
  }

  .title {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
  }

  .name {
    font-weight: 600;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    flex: 1 1 auto;
  }

  .state {
    flex: 0 0 auto;
    padding: 1px 5px;
    border-radius: 4px;
    background: rgba(249, 115, 22, 0.18);
    color: #f97316;
    font-size: 9.5px;
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }

  .state[data-tone="bad"] {
    background: rgba(239, 68, 68, 0.18);
    color: #ef4444;
  }

  .facts {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 1px 8px;
    margin: 6px 0 0;
    font-size: 11px;
  }

  .facts dt {
    color: #9aa0a6;
  }

  .facts dd {
    margin: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .dam {
    display: flex;
    align-items: baseline;
    gap: 6px;
    margin-top: 6px;
    padding: 4px 6px;
    border-radius: 6px;
    background: rgba(127, 127, 127, 0.14);
    font-size: 10.5px;
  }

  .dam[hidden] {
    display: none;
  }

  .dam span {
    flex: 0 0 auto;
    color: #f97316;
    font-weight: 600;
    letter-spacing: 0.04em;
  }

  .dam code {
    flex: 1 1 auto;
    min-width: 0;
    font: 10.5px/1.3 ui-monospace, SFMono-Regular, Menlo, monospace;
    overflow-wrap: anywhere;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-top: 8px;
  }

  button {
    appearance: none;
    padding: 3px 8px;
    border-radius: 6px;
    border: 1px solid rgba(127, 127, 127, 0.4);
    background: transparent;
    color: inherit;
    font: inherit;
    font-size: 11px;
    cursor: pointer;
  }

  button:hover {
    background: rgba(127, 127, 127, 0.18);
  }

  button:disabled {
    opacity: 0.4;
    cursor: default;
  }
`

function applyStyles(shadow) {
  try {
    const sheet = new CSSStyleSheet()
    sheet.replaceSync(CARD_CSS)
    shadow.adoptedStyleSheets = [sheet]
  } catch {
    const style = document.createElement('style')
    style.textContent = CARD_CSS
    shadow.appendChild(style)
  }
}

function copyText(text) {
  if (!text) return Promise.resolve(false)
  const clipboard = navigator.clipboard
  if (clipboard?.writeText) {
    return clipboard.writeText(text).then(
      () => true,
      () => legacyCopy(text),
    )
  }
  return Promise.resolve(legacyCopy(text))
}

function legacyCopy(text) {
  try {
    const area = document.createElement('textarea')
    area.value = text
    area.setAttribute('readonly', '')
    area.style.cssText =
      'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;pointer-events:none;'
    document.body.appendChild(area)
    area.select()
    const ok = document.execCommand?.('copy') ?? false
    area.remove()
    return ok
  } catch {
    return false
  }
}

function rect(entry) {
  return {
    left: entry.left,
    top: entry.top,
    width: entry.width,
    height: entry.height,
  }
}

export function createPreviewCard({ onHoverChange } = {}) {
  let host = null
  let refs = null
  let hovered = false
  let feedbackTimer = 0
  let descriptor = null

  function ensureHost() {
    if (host?.isConnected) return host
    host = document.createElement('div')
    host.id = HOST_ID
    host.style.display = 'none'
    const shadow = host.attachShadow({ mode: 'open' })
    applyStyles(shadow)
    shadow.innerHTML = `
      <div class="card" role="dialog" aria-label="Media preview">
        <div class="preview">
          <img class="thumb" alt="" hidden />
          <video class="thumb" muted playsinline preload="metadata" hidden></video>
          <audio controls preload="metadata" hidden></audio>
          <div class="empty" hidden>No preview</div>
          <span class="kind"></span>
        </div>
        <div class="body">
          <div class="title">
            <span class="name"></span>
            <span class="state" hidden></span>
          </div>
          <dl class="facts"></dl>
          <div class="dam" hidden><span>DAM</span><code></code></div>
          <div class="actions">
            <button type="button" data-act="copy-url">Copy URL</button>
            <button type="button" data-act="copy-svg" hidden>Copy SVG</button>
            <button type="button" data-act="copy-dam">Copy path</button>
            <button type="button" data-act="open">Open</button>
            <button type="button" data-act="assets" hidden>Assets</button>
          </div>
        </div>
      </div>
    `

    const $ = (selector) => shadow.querySelector(selector)
    refs = {
      card: $('.card'),
      preview: $('.preview'),
      image: $('img.thumb'),
      video: $('video.thumb'),
      audio: $('audio'),
      empty: $('.empty'),
      kind: $('.kind'),
      name: $('.name'),
      state: $('.state'),
      facts: $('.facts'),
      dam: $('.dam'),
      damPath: $('.dam code'),
      actions: $('.actions'),
    }

    refs.image.addEventListener('error', () => {
      if (refs.image.hidden) return
      refs.image.hidden = true
      refs.empty.hidden = false
      refs.empty.textContent = 'Preview failed to load'
    })

    refs.card.addEventListener('click', onAction)
    host.addEventListener('pointerenter', () => {
      hovered = true
      onHoverChange?.(true)
    })
    host.addEventListener('pointerleave', () => {
      hovered = false
      onHoverChange?.(false)
    })

    document.documentElement.appendChild(host)
    return host
  }

  function onAction(event) {
    const button = event.target?.closest?.('button[data-act]')
    if (!button || !descriptor) return
    event.preventDefault()
    event.stopPropagation()

    const action = button.dataset.act
    if (action === 'copy-url' || action === 'copy-dam' || action === 'copy-svg') {
      const value =
        action === 'copy-dam'
          ? descriptor.damPath
          : action === 'copy-svg'
            ? descriptor.markup
            : descriptor.url
      copyText(value).then((ok) => flash(button, ok))
      return
    }
    if (action === 'open' && descriptor.url) {
      window.open(descriptor.url, '_blank', 'noopener,noreferrer')
      return
    }
    if (action === 'assets') {
      const href = assetsConsoleUrl(descriptor.url, descriptor.damPath)
      if (href) window.open(href, '_blank', 'noopener,noreferrer')
    }
  }

  function flash(button, ok) {
    const original = button.dataset.label ?? button.textContent
    button.dataset.label = original
    button.textContent = ok ? 'Copied' : 'Copy failed'
    clearTimeout(feedbackTimer)
    feedbackTimer = window.setTimeout(() => {
      button.textContent = original
    }, 900)
  }

  function setPreview(media) {
    refs.video.pause()
    refs.video.removeAttribute('src')
    refs.video.hidden = true
    refs.audio.pause()
    refs.audio.removeAttribute('src')
    refs.audio.hidden = true
    refs.image.removeAttribute('src')
    refs.image.hidden = true
    refs.empty.hidden = true
    refs.preview.classList.toggle('no-checker', media.kind === 'audio')

    if (media.kind === 'svg') {
      if (media.previewUrl) {
        refs.image.hidden = false
        refs.image.src = media.previewUrl
      } else {
        refs.empty.hidden = false
        refs.empty.textContent = 'Inline SVG is too large to preview'
      }
      return
    }

    if (media.kind === 'audio') {
      if (!media.url) {
        refs.empty.hidden = false
        refs.empty.textContent = 'No audio source'
        return
      }
      refs.audio.hidden = false
      refs.audio.src = media.url
      return
    }

    const source = media.poster || media.url
    if (!source) {
      refs.empty.hidden = false
      refs.empty.textContent = 'No preview'
      return
    }

    // A poster is the cheapest preview; without one, load metadata and park the
    // video on its first frame instead of autoplaying.
    if (media.kind === 'video' && !media.poster) {
      refs.video.hidden = false
      refs.video.src = source
      const settle = () => {
        try {
          const target = Number.isFinite(refs.video.duration)
            ? Math.min(0.1, refs.video.duration / 2)
            : 0
          refs.video.currentTime = target
        } catch {
          // Some codecs refuse seeking before enough data is buffered.
        }
      }
      refs.video.addEventListener('loadeddata', settle, { once: true })
      return
    }

    refs.image.hidden = false
    refs.image.src = source
  }

  function setFacts(media) {
    const rows = []
    const { natural, rendered, flags } = media

    if (media.kind === 'svg') {
      rows.push(['Inline', '<svg>'])
      if (media.viewBox) {
        const box = media.viewBox
        rows.push([
          'ViewBox',
          `${box.x} ${box.y} ${Math.round(box.width)} ${Math.round(box.height)}`,
        ])
      }
      if (media.useRefs.length > 0) {
        rows.push(['<use>', `${media.useRefs.length}`])
      }
    } else if (natural.width || natural.height) {
      rows.push(['Natural', formatSize(natural)])
    }

    if (media.kind !== 'audio') rows.push(['Rendered', formatSize(rendered)])
    if (media.format) rows.push(['Format', media.format.toUpperCase()])
    const weight = formatBytes(media.bytes)
    if (weight) rows.push(['Weight', weight])

    if (media.kind === 'video' || media.kind === 'audio') {
      const duration = formatDuration(media.duration)
      if (duration) rows.push(['Duration', duration])
      rows.push([
        'Playback',
        [
          media.muted ? 'muted' : 'sound',
          media.loop ? 'loop' : null,
          media.controls ? 'controls' : null,
          media.autoplay ? 'autoplay' : null,
        ]
          .filter(Boolean)
          .join(' · '),
      ])
      if (media.kind === 'video' && media.poster) rows.push(['Poster', 'yes'])
    }

    if (media.inPicture) {
      rows.push([
        'Picture',
        `${media.sources.length} source${media.sources.length === 1 ? '' : 's'}`,
      ])
    } else {
      const candidates = countSrcsetCandidates(media.srcset)
      if (candidates > 0) rows.push(['srcset', `${candidates} candidate${candidates === 1 ? '' : 's'}`])
    }

    if (media.renditionLabel) rows.push(['Rendition', media.renditionLabel])
    if (media.kind === 'background') rows.push(['Element', media.label])

    const alt = media.alt.trim()
    if (alt && alt !== refs.name.textContent) rows.push(['Alt', alt])

    refs.facts.replaceChildren(
      ...rows.flatMap(([label, value]) => {
        const dt = document.createElement('dt')
        dt.textContent = label
        const dd = document.createElement('dd')
        dd.textContent = value
        dd.title = value
        return [dt, dd]
      }),
    )

    const states = []
    if (flags.broken) states.push(['broken', 'bad'])
    if (flags.pending) states.push(['not loaded', 'warn'])
    if (flags.placeholder) states.push(['lazy placeholder', 'warn'])
    if (flags.tracker) states.push(['1×1', 'warn'])
    if (flags.scaledUp) states.push(['upscaled', 'warn'])
    if (flags.hidden) states.push(['not rendered', 'warn'])
    if (flags.inline) states.push(['inline', null])
    if (flags.tiny) states.push(['tiny', 'warn'])

    const [label, tone] = states[0] ?? []
    refs.state.hidden = !label
    refs.state.textContent = label ?? ''
    refs.state.dataset.tone = tone ?? ''
    refs.state.title = states.map(([name]) => name).join(' · ')
  }

  function show(media, anchorEl) {
    ensureHost()
    descriptor = media

    refs.kind.textContent = media.kind === 'background' ? 'bg' : media.kind
    refs.name.textContent =
      media.alt.trim() || media.fileName || media.label || 'Media'
    refs.name.title = refs.name.textContent

    setPreview(media)
    setFacts(media)

    refs.dam.hidden = !media.damPath
    refs.damPath.textContent = media.damPath ?? ''
    refs.dam.title = media.damPath ?? ''

    const copyUrl = refs.actions.querySelector('[data-act="copy-url"]')
    const copySvg = refs.actions.querySelector('[data-act="copy-svg"]')
    const copyDam = refs.actions.querySelector('[data-act="copy-dam"]')
    const open = refs.actions.querySelector('[data-act="open"]')
    const assets = refs.actions.querySelector('[data-act="assets"]')
    copyUrl.disabled = !media.url
    copySvg.hidden = !media.markup
    copyDam.disabled = !media.damPath
    open.disabled = !media.url
    const assetsHref = assetsConsoleUrl(media.url, media.damPath)
    assets.hidden = !assetsHref

    host.style.display = 'block'
    host.style.left = '0px'
    host.style.top = '0px'

    moveTo(anchorEl)
  }

  // Keeps a pinned card glued to its element while the page scrolls.
  function moveTo(anchorEl) {
    if (!host) return
    const anchorRect = anchorEl?.getBoundingClientRect?.()
    if (!anchorRect) return
    const cardRect = refs.card.getBoundingClientRect()
    const placed = positionCard({
      anchor: rect(anchorRect),
      card: rect(cardRect),
      viewport: {
        width: window.innerWidth,
        height: window.innerHeight,
      },
    })
    host.style.left = `${placed.left}px`
    host.style.top = `${placed.top}px`
  }

  function hide() {
    if (!host) return
    refs?.video.pause()
    refs?.video.removeAttribute('src')
    refs?.audio.pause()
    refs?.audio.removeAttribute('src')
    hovered = false
    host.style.display = 'none'
    descriptor = null
  }

  function containsTarget(target) {
    return Boolean(host && target instanceof Node && host.contains(target))
  }

  function containsEvent(event) {
    if (!host) return false
    const path = event?.composedPath?.()
    if (Array.isArray(path) && path.includes(host)) return true
    return containsTarget(event?.target)
  }

  function destroy() {
    hide()
    host?.remove()
    host = null
    refs = null
  }

  return {
    show,
    hide,
    moveTo,
    destroy,
    containsTarget,
    containsEvent,
    isHovered: () => hovered,
    hostId: HOST_ID,
  }
}
