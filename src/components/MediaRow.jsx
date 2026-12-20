import {
  IconAlertTriangle,
  IconMusic,
  IconPhoto,
  IconVideo,
} from '@tabler/icons-react'
import { formatBytes, formatSize } from '../lib/media/preview.js'

function thumbSource(item) {
  if (item.kind === 'video') return item.poster || null
  if (item.kind === 'svg') return item.previewUrl || null
  if (item.kind === 'audio') return null
  return item.url || null
}

export function MediaRow({ item, selected, onSelect, onReveal }) {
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

  return (
    <button
      type="button"
      className={`media-row${selected ? ' is-selected' : ''}`}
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

      <span className="media-main">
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
  )
}
