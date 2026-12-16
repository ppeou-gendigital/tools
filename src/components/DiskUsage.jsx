import { useState } from 'react'
import {
  ActionIcon,
  Badge,
  Group,
  Paper,
  Progress,
  Skeleton,
  Text,
  ThemeIcon,
  Tooltip,
} from '@mantine/core'
import { IconCheck, IconCopy, IconFolder, IconRefresh } from '@tabler/icons-react'
import { formatBytes, formatPercent } from '../lib/monitor.js'

function bar(value, max) {
  if (!Number.isFinite(value) || !Number.isFinite(max) || max <= 0) return 0
  return Math.max(3, Math.min(100, (value / max) * 100))
}

function plural(count) {
  return `${count} path${count === 1 ? '' : 's'}`
}

function rootLabel(root) {
  if (!root) return '~'
  return String(root).replace(/^\/Users\/[^/]+/, '~')
}

export function DiskUsage({
  storage,
  loading = false,
  error = null,
  age = '',
  now = Date.now(),
  onRefresh,
}) {
  const [copied, setCopied] = useState(null)

  const scanning = Boolean(storage?.scanning)
  const rows = storage?.items ?? []
  const total = Number(storage?.scannedBytes) || 0
  const largest = rows[0]?.bytes ?? 0
  const busy = loading || scanning || (!storage && !error)
  const failure = error?.message ?? storage?.error?.message ?? ''
  const elapsed = scanning && storage?.startedAt
    ? Math.max(0, Math.floor((now - storage.startedAt) / 1000))
    : null
  const home = rootLabel(storage?.root)
  const held = rows.reduce((sum, row) => sum + (Number(row.bytes) || 0), 0)

  async function copyPath(row) {
    try {
      await navigator.clipboard.writeText(row.path)
      setCopied(row.path)
      setTimeout(() => setCopied((current) => (current === row.path ? null : current)), 1500)
    } catch {
      // Clipboard writes can be refused in a preview page; the path is still readable.
    }
  }

  const footnotes = []
  if (rows.length && total) {
    footnotes.push(`Top ${rows.length} hold ${formatBytes(held)} of ${formatBytes(total)} in ${home}`)
  }
  if (storage?.skipped) footnotes.push(`${plural(storage.skipped)} unreadable`)
  else if (storage?.partial) footnotes.push('scan incomplete')
  if (failure && rows.length) footnotes.push(`last scan failed: ${failure}`)
  if (storage?.durationMs) footnotes.push(`scanned in ${Math.round(storage.durationMs / 1000)}s`)

  return (
    <Paper withBorder radius="md" p="sm" className="disk-panel">
      <Group justify="space-between" align="center" gap="xs" mb={8} wrap="wrap">
        <Group gap={6} align="center" wrap="wrap" style={{ minWidth: 0 }}>
          <ThemeIcon variant="light" color="green" size={22} radius="sm">
            <IconFolder size={14} />
          </ThemeIcon>
          <Text size="sm" fw={600}>
            Top disk usage
          </Text>
          <Tooltip label={storage?.root || 'Home folder'}>
            <Badge size="xs" variant="light" color="gray">
              {home}
            </Badge>
          </Tooltip>
          {scanning ? (
            <Badge size="xs" variant="light" color="orange" tt="none">
              {elapsed == null ? 'Scanning' : `Scanning ${elapsed}s`}
            </Badge>
          ) : null}
          {age ? (
            <Text size="xs" c="dimmed" className="section-age">
              {age}
            </Text>
          ) : null}
        </Group>
        <Tooltip label={scanning ? 'Scanning disk…' : 'Scan disk again'}>
          <ActionIcon
            size="sm"
            variant="subtle"
            color="gray"
            loading={busy}
            onClick={onRefresh}
            aria-label="Scan disk usage again"
          >
            <IconRefresh size={14} />
          </ActionIcon>
        </Tooltip>
      </Group>

      {rows.length ? (
        <div className="disk-list">
          {rows.map((row, index) => (
            <div className="top-row disk-row" key={row.path || row.rel || index}>
              <div className="top-row-head">
                <Text size="xs" c="dimmed" className="top-rank">
                  {index + 1}
                </Text>
                <Tooltip label={row.path || row.rel} multiline maw={560} disabled={!row.path}>
                  <Text size="xs" className="top-name">
                    {row.rel || row.name}
                  </Text>
                </Tooltip>
                <Text size="xs" className="top-value">
                  {formatBytes(row.bytes)}
                </Text>
                <Tooltip label={copied === row.path ? 'Copied' : 'Copy path'}>
                  <ActionIcon
                    size={18}
                    variant="subtle"
                    color="gray"
                    className="disk-copy"
                    aria-label={`Copy path ${row.path || row.name}`}
                    onClick={() => copyPath(row)}
                  >
                    {copied === row.path ? <IconCheck size={12} /> : <IconCopy size={12} />}
                  </ActionIcon>
                </Tooltip>
              </div>
              <Progress
                value={bar(row.bytes, largest)}
                size={4}
                radius="xl"
                color="green"
                className="top-bar"
              />
              <Text size="xs" c="dimmed" className="top-sub">
                {total
                  ? `${formatPercent((row.bytes / total) * 100, 1)} of ${
                      home === '~' ? 'home' : home
                    }`
                  : ''}
              </Text>
            </div>
          ))}
        </div>
      ) : busy ? (
        <div className="top-list" aria-busy="true">
          <Text size="xs" c="dimmed">
            {elapsed == null
              ? `Scanning ${home}…`
              : `Scanning ${home}… ${elapsed}s (a full scan can take a minute)`}
          </Text>
          {[0, 1, 2, 3].map((key) => (
            <Skeleton key={key} height={26} radius="sm" />
          ))}
        </div>
      ) : (
        <Text size="xs" c={failure ? 'red' : 'dimmed'} ta="center" py="md">
          {failure || 'Nothing scanned yet. Press refresh to scan the home folder.'}
        </Text>
      )}

      {footnotes.length ? (
        <Text size="xs" c="dimmed" mt={8} className="top-foot">
          {footnotes.join(' · ')}
        </Text>
      ) : null}
    </Paper>
  )
}
