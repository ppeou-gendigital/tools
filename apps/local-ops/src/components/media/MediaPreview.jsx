import { useEffect, useState } from 'react'
import { Badge, Button, Group, Text } from '@mantine/core'
import {
  IconAlertTriangle,
  IconExternalLink,
  IconLink,
  IconMusic,
  IconPhoto,
} from '@tabler/icons-react'
import {
  assetsConsoleUrl,
  countSrcsetCandidates,
  formatBytes,
  formatDuration,
  formatFromUrl,
  formatSize,
} from '../../lib/media/preview.js'
import { copyText } from '../../lib/media/clipboard.js'

function previewSource(item) {
  if (item.kind === 'svg') return item.previewUrl || null
  if (item.kind === 'audio') return null
  if (item.kind === 'video') return item.poster || item.url || null
  return item.url || null
}

function sourceCondition(source) {
  const parts = [
    source.type,
    source.media,
    source.sizes ? `sizes ${source.sizes}` : null,
  ]
  return parts.filter(Boolean).join(' · ')
}

function fileNameFromUrl(url) {
  if (!url || /^data:/i.test(url)) return ''
  try {
    return decodeURIComponent(new URL(url).pathname.split('/').pop() ?? '')
  } catch {
    return url
  }
}

function factsFor(item) {
  const rows = []
  const { natural, rendered } = item

  if (item.kind === 'svg') {
    rows.push(['Element', '<svg>'])
    if (item.viewBox) {
      const box = item.viewBox
      rows.push([
        'ViewBox',
        `${box.x} ${box.y} ${Math.round(box.width)} ${Math.round(box.height)}`,
      ])
    }
    if (item.useRefs?.length) rows.push(['<use>', String(item.useRefs.length)])
  } else if (natural.width || natural.height) {
    rows.push(['Natural', formatSize(natural)])
  }

  if (item.kind !== 'audio' && (rendered.width || rendered.height)) {
    rows.push(['Rendered', formatSize(rendered)])
  }
  if (item.format) rows.push(['Format', item.format.toUpperCase()])
  const weight = formatBytes(item.bytes)
  if (weight) rows.push(['Weight', weight])

  if (item.kind === 'video' || item.kind === 'audio') {
    const duration = formatDuration(item.duration)
    if (duration) rows.push(['Duration', duration])
    const playback = [
      item.muted ? 'muted' : 'sound',
      item.loop ? 'loop' : null,
      item.controls ? 'controls' : null,
      item.autoplay ? 'autoplay' : null,
    ]
      .filter(Boolean)
      .join(' · ')
    if (playback) rows.push(['Playback', playback])
    if (item.kind === 'video' && item.poster) rows.push(['Poster', 'yes'])
  }

  if (item.inPicture) {
    const count = item.sources?.length ?? 0
    rows.push(['Picture', `${count} source${count === 1 ? '' : 's'}`])
  } else {
    const candidates =
      item.srcsetCandidates?.length ?? countSrcsetCandidates(item.srcset)
    if (candidates > 0) {
      rows.push(['srcset', `${candidates} candidate${candidates === 1 ? '' : 's'}`])
    }
  }

  if (item.renditionLabel) rows.push(['Rendition', item.renditionLabel])
  if (item.kind === 'background') rows.push(['Element', item.label])

  const alt = item.alt?.trim()
  if (alt) rows.push(['Alt', alt])

  return rows
}

function flagsFor(item) {
  const flags = []
  if (item.flags?.broken) flags.push(['broken', 'bad'])
  if (item.flags?.pending) flags.push(['not loaded', 'warn'])
  if (item.flags?.placeholder) flags.push(['lazy placeholder', 'warn'])
  if (item.flags?.fallback) flags.push(['declared', 'warn'])
  if (item.flags?.tracker) flags.push(['1×1', 'warn'])
  if (item.flags?.scaledUp) flags.push(['upscaled', 'warn'])
  if (item.flags?.hidden) flags.push(['not rendered', 'warn'])
  if (item.flags?.tiny) flags.push(['tiny', 'warn'])
  if (item.flags?.inline) flags.push(['inline', null])
  if (item.flags?.background) flags.push(['background', null])
  if (item.inView === false) flags.push(['offscreen', null])
  return flags
}

function CandidateList({ label, entries, name, meta }) {
  if (!entries.length) return null
  return (
    <div className="media-sources">
      <Text size="10px" c="dimmed">
        {label}
      </Text>
      {entries.slice(0, 6).map((entry, index) => (
        <div
          key={`${entry.url || index}-${index}`}
          className="media-source"
          data-state={
            entry.selected
              ? 'selected'
              : entry.matchesMedia === false
                ? 'inactive'
                : undefined
          }
          title={entry.url}
        >
          <span className="media-source-name">{name(entry)}</span>
          <span className="media-source-meta">{meta(entry)}</span>
          {entry.selected ? (
            <span className="media-source-badge">using</span>
          ) : null}
        </div>
      ))}
    </div>
  )
}

function PreviewBox({ item }) {
  if (item.kind === 'audio') {
    return item.url ? (
      <audio className="media-side-audio" controls preload="metadata" src={item.url} />
    ) : (
      <div className="media-side-placeholder">
        <IconMusic size={28} stroke={1.4} />
        <Text size="10px" c="dimmed">
          No audio source
        </Text>
      </div>
    )
  }

  const source = previewSource(item)
  if (!source) {
    return (
      <div className="media-side-placeholder">
        <IconPhoto size={28} stroke={1.4} />
        <Text size="10px" c="dimmed">
          {item.kind === 'svg' ? 'Inline SVG is too large to preview' : 'No preview'}
        </Text>
      </div>
    )
  }

  // A poster is the cheapest preview; without one, park the video on its first
  // frame with a media fragment instead of autoplaying.
  if (item.kind === 'video' && !item.poster) {
    return (
      <video
        className="media-side-media"
        src={`${item.url}#t=0.1`}
        muted
        playsInline
        preload="metadata"
      />
    )
  }

  return <img className="media-side-media" src={source} alt="" />
}

export function MediaPreview({ item, onOpen }) {
  const [copied, setCopied] = useState(null)

  useEffect(() => {
    setCopied(null)
  }, [item?.id])

  if (!item) {
    return (
      <aside className="media-side media-side-idle" aria-label="Media preview">
        <IconPhoto size={30} stroke={1.3} />
        <Text size="xs" c="dimmed" ta="center" mt={8}>
          Hover a row to preview it here. Click a row to pin it.
        </Text>
      </aside>
    )
  }

  const name = item.alt?.trim() || item.fileName || item.label || 'Media'
  const facts = factsFor(item)
  const flags = flagsFor(item)
  const assets = assetsConsoleUrl(item.url, item.damPath)
  const declaredSources = Array.isArray(item.sources) ? item.sources : []
  const srcsetCandidates = Array.isArray(item.srcsetCandidates)
    ? item.srcsetCandidates
    : []

  async function copy(what, value) {
    const ok = await copyText(value)
    setCopied(ok ? what : `${what}-failed`)
    window.setTimeout(() => setCopied(null), 900)
  }

  return (
    <aside className="media-side" aria-label="Media preview">
      <div className="media-side-card">
        <PreviewBox item={item} />
        <div className="media-side-title">
          <Text size="sm" fw={700} lineClamp={2} title={name}>
            {name}
          </Text>
          <Group gap={4}>
            <Badge size="xs" variant="light">
              {item.kind === 'background' ? 'bg' : item.kind}
            </Badge>
            {flags.map(([label, tone]) => (
              <Badge
                key={label}
                size="xs"
                variant="light"
                color={tone === 'bad' ? 'red' : tone === 'warn' ? 'orange' : 'gray'}
              >
                {label}
              </Badge>
            ))}
          </Group>
        </div>

        {facts.length > 0 ? (
          <dl className="media-facts">
            {facts.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd title={value}>{value}</dd>
              </div>
            ))}
          </dl>
        ) : null}

        {declaredSources.length > 0 ? (
          <CandidateList
            label={item.inPicture ? 'Picture sources' : 'Sources'}
            entries={declaredSources}
            name={(source) =>
              source.type || formatFromUrl(source.src) || 'source'
            }
            meta={(source) =>
              sourceCondition(source) || source.srcset || source.src || '—'
            }
          />
        ) : null}

        {srcsetCandidates.length > 0 ? (
          <CandidateList
            label="srcset"
            entries={srcsetCandidates}
            name={(candidate) => candidate.descriptor || '1x'}
            meta={(candidate) => fileNameFromUrl(candidate.url)}
          />
        ) : null}

        {item.damPath ? (
          <div className="media-side-dam">
            <Text size="10px" c="dimmed">
              DAM
            </Text>
            <code title={item.damPath}>{item.damPath}</code>
          </div>
        ) : null}
      </div>

      <div className="media-side-actions">
        <Button
          size="compact-xs"
          variant="default"
          leftSection={<IconLink size={12} />}
          disabled={!item.url}
          onClick={() => copy('url', item.url)}
        >
          {copied === 'url' ? 'Copied' : copied === 'url-failed' ? 'Copy failed' : 'Copy URL'}
        </Button>
        <Button
          size="compact-xs"
          variant="default"
          leftSection={<IconExternalLink size={12} />}
          disabled={!item.url}
          onClick={() => onOpen(item.url)}
        >
          Open
        </Button>
        <Button
          size="compact-xs"
          variant="default"
          leftSection={<IconLink size={12} />}
          disabled={!item.damPath}
          onClick={() => copy('path', item.damPath)}
        >
          {copied === 'path'
            ? 'Copied'
            : copied === 'path-failed'
              ? 'Copy failed'
              : 'Copy path'}
        </Button>
        {assets ? (
          <Button
            size="compact-xs"
            variant="default"
            leftSection={<IconExternalLink size={12} />}
            onClick={() => onOpen(assets)}
          >
            Assets
          </Button>
        ) : null}
      </div>

      {item.flags?.broken ? (
        <Text size="10px" c="red" ta="center">
          <IconAlertTriangle size={11} /> The image failed to load on the page.
        </Text>
      ) : null}
    </aside>
  )
}
