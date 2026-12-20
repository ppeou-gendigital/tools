import {
  Alert,
  Badge,
  Button,
  Group,
  Text,
  Tooltip,
} from '@mantine/core'
import {
  IconAlertTriangle,
  IconCopy,
  IconCrosshair,
  IconExternalLink,
} from '@tabler/icons-react'
import {
  assetsConsoleUrl,
  countSrcsetCandidates,
  formatBytes,
  formatDuration,
  formatSize,
} from '../lib/media/preview.js'

export function MediaDetail({ item, onReveal, onOpen, onCopy, copied }) {
  if (!item) {
    return (
      <div className="detail-empty">
        <Text size="xs" c="dimmed">
          Select media to preview it.
        </Text>
      </div>
    )
  }

  const name = item.alt?.trim() || item.fileName || item.label || 'Media'
  const assetsHref = assetsConsoleUrl(item.url, item.damPath)
  const playback = [
    item.muted ? 'muted' : 'sound',
    item.loop ? 'loop' : null,
    item.autoplay ? 'autoplay' : null,
    item.controls ? 'controls' : null,
  ]
    .filter(Boolean)
    .join(' · ')

  const kindLabel =
    item.kind === 'background'
      ? 'CSS background'
      : item.kind === 'video'
        ? 'Video'
        : item.kind === 'svg'
          ? 'Inline SVG'
          : item.kind === 'audio'
            ? 'Audio'
            : item.inPicture
              ? 'Picture (responsive)'
              : 'Image'

  const facts = [['Kind', kindLabel]]
  if (item.kind === 'svg') {
    if (item.viewBox) {
      const box = item.viewBox
      facts.push([
        'ViewBox',
        `${box.x} ${box.y} ${Math.round(box.width)} ${Math.round(box.height)}`,
      ])
    }
    if (item.useRefs?.length > 0) facts.push(['<use>', `${item.useRefs.length}`])
  } else {
    facts.push([
      'Natural',
      item.natural.width ? formatSize(item.natural) : 'unknown',
    ])
  }
  if (item.kind !== 'audio') {
    facts.push(['Rendered', formatSize(item.rendered)])
  }
  facts.push(
    ['Format', item.format ? item.format.toUpperCase() : 'unknown'],
    ['Weight', formatBytes(item.bytes) ?? 'not reported'],
    ['Alt', item.alt.trim() || '(empty)'],
    ['Loading', item.loading || 'eager'],
  )
  if (item.fetchPriority) facts.push(['Fetch priority', item.fetchPriority])
  if (item.kind === 'video' || item.kind === 'audio') {
    facts.push(['Duration', formatDuration(item.duration) ?? 'unknown'])
    facts.push(['Playback', playback])
  }
  if (item.inPicture || item.sources.length > 0) {
    facts.push(['<source>', `${item.sources.length}`])
  }
  const candidates = countSrcsetCandidates(item.srcset)
  if (candidates > 0) facts.push(['srcset', `${candidates} candidates`])
  if (item.sizes) facts.push(['sizes', item.sizes])
  facts.push(['DOM', item.label])
  if (item.frameUrl) facts.push(['Frame', item.frameUrl])

  return (
    <div>
      <div className="detail-head">
        <div style={{ minWidth: 0 }}>
          <Text className="detail-name" title={name}>
            {name}
          </Text>
          <Group gap={4} mt={3}>
            <Badge size="xs" variant="light">
              {item.kind === 'background' ? 'bg' : item.kind}
            </Badge>
            {item.flags?.broken ? (
              <Badge size="xs" color="red" variant="light">
                broken
              </Badge>
            ) : null}
            {item.flags?.pending ? (
              <Badge size="xs" color="orange" variant="light">
                lazy pending
              </Badge>
            ) : null}
            {item.flags?.placeholder ? (
              <Badge size="xs" color="orange" variant="light">
                placeholder
              </Badge>
            ) : null}
            {item.flags?.inline ? (
              <Badge size="xs" variant="light">
                inline
              </Badge>
            ) : null}
            {item.flags?.tracker ? (
              <Badge size="xs" color="yellow" variant="light">
                1×1
              </Badge>
            ) : null}
            {item.flags?.scaledUp ? (
              <Badge size="xs" color="yellow" variant="light">
                upscaled
              </Badge>
            ) : null}
            {item.count > 1 ? (
              <Badge size="xs" variant="light">
                reused ×{item.count}
              </Badge>
            ) : null}
          </Group>
        </div>

        <Group gap={4} wrap="nowrap">
          <Tooltip label="Scroll the page to this element and flash it">
            <Button
              size="compact-xs"
              variant="light"
              color="orange"
              leftSection={<IconCrosshair size={12} />}
              onClick={() => onReveal(item)}
            >
              Reveal
            </Button>
          </Tooltip>
          <Tooltip label="Open the media in a new tab">
            <Button
              size="compact-xs"
              variant="default"
              leftSection={<IconExternalLink size={12} />}
              disabled={!item.url}
              onClick={() => onOpen(item.url)}
            >
              Open
            </Button>
          </Tooltip>
        </Group>
      </div>

      <div className="detail-preview">
        {item.flags?.broken ? (
          <Alert color="red" variant="light" title="This image failed to load" m="sm">
            <Text size="xs">{item.url}</Text>
          </Alert>
        ) : item.kind === 'svg' ? (
          item.previewUrl ? (
            <img src={item.previewUrl} alt={item.alt || 'Inline SVG'} />
          ) : (
            <Text size="xs" c="dimmed" p="md">
              Inline SVG is too large to preview.
            </Text>
          )
        ) : item.kind === 'audio' ? (
          <audio src={item.url} controls preload="metadata" />
        ) : item.kind === 'video' ? (
          <video
            src={item.url}
            poster={item.poster || undefined}
            controls
            muted
            playsInline
            preload="metadata"
            onLoadedMetadata={(event) => {
              const video = event.currentTarget
              try {
                video.currentTime = Number.isFinite(video.duration)
                  ? Math.min(0.1, video.duration / 2)
                  : 0
              } catch {
                // Seeking is best effort.
              }
            }}
          />
        ) : item.url ? (
          <img src={item.url} alt={item.alt || ''} />
        ) : (
          <Text size="xs" c="dimmed" p="md">
            No preview available.
          </Text>
        )}
      </div>

      {item.flags?.placeholder ? (
        <Alert
          color="orange"
          variant="light"
          py={6}
          mb={8}
          icon={<IconAlertTriangle size={14} />}
        >
          <Text size="xs">
            The page is still showing a lazy-load placeholder. The real asset is
            read from <code>data-src</code>.
          </Text>
        </Alert>
      ) : null}

      <dl className="facts">
        {facts.map(([label, value]) => (
          <div key={label} className="fact">
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>

      {item.url ? (
        <section className="section">
          <div className="section-head">
            <Text size="10px" fw={700} tt="uppercase" c="dimmed">
              URL
            </Text>
            <Button
              size="compact-xs"
              variant="subtle"
              leftSection={<IconCopy size={12} />}
              onClick={() => onCopy(item.url, `url:${item.id}`)}
            >
              {copied === `url:${item.id}` ? 'Copied' : 'Copy URL'}
            </Button>
          </div>
          <code className="mono">{item.url}</code>
        </section>
      ) : null}

      {item.damPath ? (
        <section className="section">
          <div className="section-head">
            <Group gap={6}>
              <Text size="10px" fw={700} tt="uppercase" c="orange">
                AEM DAM
              </Text>
              {item.renditionLabel ? (
                <Badge size="xs" variant="light" color="orange">
                  {item.renditionLabel}
                </Badge>
              ) : null}
            </Group>
            <Group gap={4}>
              {assetsHref ? (
                <Button
                  size="compact-xs"
                  variant="subtle"
                  onClick={() => onOpen(assetsHref)}
                >
                  Assets console
                </Button>
              ) : null}
              <Button
                size="compact-xs"
                variant="subtle"
                leftSection={<IconCopy size={12} />}
                onClick={() => onCopy(item.damPath, `dam:${item.id}`)}
              >
                {copied === `dam:${item.id}` ? 'Copied' : 'Copy path'}
              </Button>
            </Group>
          </div>
          <code className="mono">{item.damPath}</code>
        </section>
      ) : null}

      {item.sources.length > 0 || item.srcset ? (
        <details className="section">
          <summary>
            Sources ({item.sources.length} ·{' '}
            {item.srcset ? `${candidates} in srcset` : 'no srcset'})
          </summary>
          {item.srcset ? (
            <div className="source-row">
              <span>img srcset</span>
              <code>{item.srcset}</code>
            </div>
          ) : null}
          {item.sources.map((source, index) => (
            <div className="source-row" key={`${source.srcset}${source.src}${index}`}>
              <span>{source.type || `source ${index + 1}`}</span>
              <code>
                {source.srcset || source.src}
                {source.media ? ` · ${source.media}` : ''}
                {source.sizes ? ` · sizes="${source.sizes}"` : ''}
              </code>
            </div>
          ))}
        </details>
      ) : null}
    </div>
  )
}
