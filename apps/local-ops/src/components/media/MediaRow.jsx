import { useRef, useState } from 'react'
import {
  IconAlertTriangle,
  IconCheck,
  IconCopy,
  IconExternalLink,
  IconMusic,
  IconPhoto,
  IconVideo,
} from '@tabler/icons-react'
import { copyText } from '../../lib/media/clipboard.js'
import { formatBytes, formatSize } from '../../lib/media/preview.js'

function thumbSource(item) {
  if (item.kind === 'video') return item.poster || null
  if (item.kind === 'svg') return item.previewUrl || null
  if (item.kind === 'audio') return null
  return item.url || null
}

export function MediaRow({ item, selected, onSelect, onReveal, onOpen }) {
  const [copied, setCopied] = useState(false)
  const copyTimer = useRef(0)
  const source = thumbSource(item)
  const name = item.alt?.trim() || item.fileName || item.label || 'Media'
  const bits = [
    item.natural.width ? formatSize(item.natural) : null,
    item.format ? item.format.toUpperCase() : null,
    formatBytes(item.bytes),
  ].filter(Boolean)

  const flags = []
  if (item.inView === false) flags.push(['offscreen', null])
  if (item.flags?.broken) flags.push(['broken', 'bad'])
  if (item.flags?.pending) flags.push(['lazy', 'warn'])
  if (item.flags?.placeholder) flags.push(['placeholder', 'warn'])
  if (item.flags?.tracker) flags.push(['1×1', 'warn'])
  if (item.kind === 'background') flags.push(['bg', null])
  if (item.flags?.inline) flags.push(['inline', null])
  if (item.kind === 'audio') flags.push(['audio', null])
  if (item.frameId) flags.push(['frame', null])
  if (item.count > 1) flags.push([`×${item.count}`, null])

  function keep(event) {
    event.stopPropagation()
  }

  // The actions live beside the row rather than inside it: a button inside a
  // button is invalid, and the row would swallow their clicks.
  function copyUrl(event) {
    keep(event)
    copyText(item.url).then((ok) => {
      setCopied(ok)
      window.clearTimeout(copyTimer.current)
      copyTimer.current = window.setTimeout(() => setCopied(false), 900)
    })
  }

  function openUrl(event) {
    keep(event)
    onOpen(item.url)
  }

  return (
    <div className={`media-row${selected ? ' is-selected' : ''}`}>
      <button
        type="button"
        className="media-row-main"
        onClick={() => onSelect(item)}
        onDoubleClick={() => onReveal(item)}
        title={item.url || name}
        aria-current={selected ? 'true' : undefined}
      >
        <span className="media-thumb">
          {source ? (
            <img src={source} alt="" loading="lazy" />
          ) : item.kind === 'video' ? (
            <IconVideo size={16} stroke={1.6} />
          ) : item.kind === 'audio' ? (
            <IconMusic size={16} stroke={1.6} />
          ) : (
            <IconPhoto size={16} stroke={1.6} />
          )}
          {item.flags?.broken ? (
            <span className="thumb-flag" title="The image failed to load">
              <IconAlertTriangle size={12} />
            </span>
          ) : null}
        </span>

        <span className="media-row-text">
          <span className="media-name">{name}</span>
          <span className="media-sub">{bits.join(' · ') || 'no intrinsic size'}</span>
          {item.damPath ? <span className="media-dam">{item.damPath}</span> : null}
        </span>

        {flags.length > 0 ? (
          <span className="media-flags">
            {flags.slice(0, 3).map(([label, tone]) => (
              <span key={label} className="flag" data-tone={tone ?? undefined}>
                {label}
              </span>
            ))}
          </span>
        ) : null}
      </button>

      <span className="media-actions">
        <button
          type="button"
          className="media-action"
          onClick={copyUrl}
          disabled={!item.url}
          title={copied ? 'Copied' : 'Copy URL'}
          aria-label="Copy media URL"
          data-copied={copied ? 'true' : undefined}
        >
          {copied ? <IconCheck size={13} /> : <IconCopy size={13} />}
        </button>
        <button
          type="button"
          className="media-action"
          onClick={openUrl}
          disabled={!item.url}
          title="Open in a new tab"
          aria-label="Open media in a new tab"
        >
          <IconExternalLink size={13} />
        </button>
      </span>
    </div>
  )
}
