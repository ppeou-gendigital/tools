import {
  ActionIcon,
  Group,
  Paper,
  Progress,
  Skeleton,
  Text,
  ThemeIcon,
  Tooltip,
} from '@mantine/core'
import { IconChartBar, IconCpu, IconRefresh, IconSkull } from '@tabler/icons-react'
import { formatBytes, formatPercent } from '../lib/monitor.js'

function bar(value, max) {
  if (!Number.isFinite(value) || !Number.isFinite(max) || max <= 0) return 0
  return Math.max(3, Math.min(100, (value / max) * 100))
}

function plural(count) {
  return `${count} proc${count === 1 ? '' : 's'}`
}

// Inclusive rounding: a busy app at 0.4% keeps one decimal instead of "0%".
function cpuText(cpu) {
  if (cpu == null || !Number.isFinite(cpu)) return '—'
  return formatPercent(cpu, cpu > 0 && cpu < 1 ? 1 : 0)
}

function TopList({
  title,
  icon,
  color,
  kind,
  rows = [],
  mode,
  memory,
  cores,
  serverPid,
  age,
  loading,
  onRefresh,
  onKill,
}) {
  const key = kind === 'rss' ? 'rss' : 'cpu'
  const max = rows[0]?.[key] ?? 0
  const total = rows.reduce((sum, row) => sum + (Number(row[key]) || 0), 0)
  const footnote =
    kind === 'rss'
      ? memory?.used
        ? `Top 10 hold ${formatBytes(total)} of ${formatBytes(memory.used)} used`
        : ''
      : `Top 10 ≈ ${formatPercent(total, 0)} of one core${
          cores ? ` · ${formatPercent(total / cores, 1)} of all ${cores}` : ''
        }`

  return (
    <Paper withBorder radius="md" p="sm">
      <Group justify="space-between" align="center" gap="xs" mb={8} wrap="nowrap">
        <Group gap={6} align="center" wrap="nowrap" style={{ minWidth: 0 }}>
          <ThemeIcon variant="light" color={color} size={22} radius="sm">
            {icon}
          </ThemeIcon>
          <Text size="sm" fw={600}>
            {title}
          </Text>
          {age ? (
            <Text size="xs" c="dimmed" className="section-age">
              {age}
            </Text>
          ) : null}
        </Group>
        <Tooltip label="Refresh top lists">
          <ActionIcon
            size="sm"
            variant="subtle"
            color="gray"
            loading={loading}
            onClick={onRefresh}
            aria-label="Refresh top processes"
          >
            <IconRefresh size={14} />
          </ActionIcon>
        </Tooltip>
      </Group>

      {rows.length ? (
        <div className="top-list">
          {rows.map((row, index) => {
            const isApp = mode === 'apps'
            const name = row.name
            const value = kind === 'rss' ? formatBytes(row[key]) : cpuText(row[key])
            const other = kind === 'rss' ? `CPU ${cpuText(row.cpu)}` : `RAM ${formatBytes(row.rss)}`
            const lead = isApp ? plural(row.count) : `pid ${row.pid}`
            const killPids = isApp ? row.pids ?? [row.pid] : [row.pid]
            const canKill = isApp || row.pid !== serverPid

            return (
              <div className="top-row" key={isApp ? `${name}-${row.pid}` : row.pid}>
                <div className="top-row-head">
                  <Text size="xs" c="dimmed" className="top-rank">
                    {index + 1}
                  </Text>
                  <Tooltip
                    label={
                      <Text size="xs">
                        {row.path || name}
                        {isApp && row.path ? ` · ${plural(row.count)} · pid ${row.pid}` : ''}
                      </Text>
                    }
                    multiline
                    maw={520}
                    disabled={!row.path}
                  >
                    <Text size="xs" className="top-name">
                      {name}
                    </Text>
                  </Tooltip>
                  <Text size="xs" className="top-value">
                    {value}
                  </Text>
                  {canKill ? (
                    <Tooltip
                      label={
                        killPids.length > 1
                          ? `Quit ${name} (${killPids.length} processes)`
                          : `Kill ${name} (pid ${row.pid})`
                      }
                    >
                      <ActionIcon
                        size={18}
                        variant="subtle"
                        color="red"
                        className="top-kill"
                        aria-label={`Kill ${name}`}
                        onClick={() => onKill?.({ name, pids: killPids, command: row.path })}
                      >
                        <IconSkull size={12} />
                      </ActionIcon>
                    </Tooltip>
                  ) : (
                    <span />
                  )}
                </div>
                <Progress
                  value={bar(row[key], max)}
                  size={4}
                  radius="xl"
                  color={color}
                  className="top-bar"
                />
                <Text size="xs" c="dimmed" className="top-sub">
                  {lead} · {other}
                </Text>
              </div>
            )
          })}
        </div>
      ) : (
        <Text size="xs" c="dimmed" ta="center" py="md">
          Nothing sampled yet.
        </Text>
      )}

      {rows.length && footnote ? (
        <Text size="xs" c="dimmed" mt={8} className="top-foot">
          {footnote}
        </Text>
      ) : null}
    </Paper>
  )
}

// Two sibling panels so the parent grid can place them beside the ports panel:
// CPU first, memory second.
export function TopProcesses({
  processes,
  mode = 'apps',
  loading = false,
  memory,
  cores,
  age = '',
  serverPid = null,
  onRefresh,
  onKill,
}) {
  if (!processes) {
    return (
      <>
        {[0, 1].map((key) => (
          <Skeleton key={key} height={loading ? 300 : 180} radius="md" />
        ))}
      </>
    )
  }

  const lists = processes[mode] ?? { memory: [], cpu: [] }
  const common = {
    mode,
    loading,
    age,
    serverPid,
    onRefresh,
    onKill,
  }

  return (
    <>
      <TopList
        title="Top CPU"
        kind="cpu"
        rows={lists.cpu}
        cores={cores}
        color="orange"
        icon={<IconCpu size={14} />}
        {...common}
      />
      <TopList
        title="Top memory"
        kind="rss"
        rows={lists.memory}
        memory={memory}
        color="blue"
        icon={<IconChartBar size={14} />}
        {...common}
      />
    </>
  )
}
