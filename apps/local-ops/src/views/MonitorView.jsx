import { useState } from 'react'
import {
  ActionIcon,
  Alert,
  Button,
  Group,
  SegmentedControl,
  Skeleton,
  Text,
  ThemeIcon,
  Title,
  Tooltip,
} from '@mantine/core'
import {
  IconAlertTriangle,
  IconArrowLeft,
  IconCpu,
  IconDatabase,
  IconNetwork,
  IconRefresh,
  IconServer2,
} from '@tabler/icons-react'
import { ConfirmKill } from '../components/ConfirmKill.jsx'
import { DiskUsage } from '../components/DiskUsage.jsx'
import { MetricCard } from '../components/MetricCard.jsx'
import { PortsTable } from '../components/PortsTable.jsx'
import { TopProcessList } from '../components/TopProcesses.jsx'
import { useMonitor } from '../hooks/useMonitor.js'
import { useTicker } from '../hooks/useOps.js'
import { formatAgo } from '../lib/format.js'
import {
  formatBytes,
  formatLoad,
  formatPercent,
  formatRate,
  formatUptime,
} from '../lib/monitor.js'

export function MonitorView({ client, onBack }) {
  const { data, at, loading, errors, refresh } = useMonitor(client)
  const now = useTicker(1000)
  const [pending, setPending] = useState(null)
  const [busyAll, setBusyAll] = useState(false)
  const [mode, setMode] = useState('apps')

  const system = data.system
  const storage = data.storage
  const cpu = system?.cpu
  const memory = system?.memory
  const disk = system?.disk
  const network = system?.network
  const memoryPercent = memory?.total ? (memory.used / memory.total) * 100 : null
  const error = errors.system ?? errors.processes ?? errors.ports
  const serverPid = data.serverPid ?? null

  async function refreshAll() {
    setBusyAll(true)
    try {
      await refresh('all')
    } finally {
      setBusyAll(false)
    }
  }

  function requestKill(target) {
    const pids = target?.pids ?? []
    if (!pids.length) return
    const note = pids.includes(serverPid)
      ? 'This selection includes the Local Ops server itself; it is refused and left running.'
      : /opencode|openchamber/i.test(target.name ?? '')
        ? 'This app hosts the session and dashboard you are using — killing it ends this chat.'
        : ''
    setPending({ ...target, pids, note })
  }

  function ageOf(section) {
    return at[section] ? formatAgo(at[section], now) : ''
  }

  const processList = {
    processes: data.processes,
    mode,
    loading: loading.processes,
    memory,
    cores: cpu?.cores,
    age: ageOf('processes'),
    serverPid,
    onRefresh: () => refresh('processes'),
    onKill: requestKill,
  }

  // One column per category: its metric card sits directly on top of its list,
  // and the column order is the reading order at every breakpoint.
  const columns = [
    {
      key: 'disk',
      card: {
        icon: <IconServer2 size={15} />,
        label: 'Disk',
        color: 'green',
        value: `${formatBytes(disk?.used)} used`,
        percent: disk?.capacity,
        meta: `${formatBytes(disk?.available)} free of ${formatBytes(disk?.total)}`,
        footer: disk?.mount || '—',
      },
      panel: (
        <DiskUsage
          storage={storage}
          loading={loading.storage}
          error={errors.storage}
          age={storage?.at ? formatAgo(storage.at, now) : ''}
          now={now}
          onRefresh={() => refresh('storage')}
        />
      ),
    },
    {
      key: 'cpu',
      card: {
        icon: <IconCpu size={15} />,
        label: 'CPU',
        color: 'orange',
        value: cpu?.usage == null ? '—' : formatPercent(cpu.usage),
        percent: cpu?.usage,
        meta: `load ${formatLoad(cpu?.load)}`,
        footer: `${cpu?.cores ?? '—'} cores · ${cpu?.model || 'unknown'}`,
      },
      panel: <TopProcessList kind="cpu" {...processList} />,
    },
    {
      key: 'memory',
      card: {
        icon: <IconDatabase size={15} />,
        label: 'Memory',
        color: 'blue',
        value: `${formatBytes(memory?.used)} used`,
        percent: memoryPercent,
        meta: `${formatBytes(memory?.available)} available of ${formatBytes(memory?.total)}`,
        footer: `swap ${formatBytes(memory?.swapUsed)}${
          memory?.wired ? ` · wired ${formatBytes(memory.wired)}` : ''
        }`,
      },
      panel: <TopProcessList kind="rss" {...processList} />,
    },
    {
      key: 'network',
      card: {
        icon: <IconNetwork size={15} />,
        label: 'Network',
        color: 'cyan',
        value: `↓ ${formatRate(network?.rxRate)}`,
        meta: `↑ ${formatRate(network?.txRate)}`,
        footer: `${network?.interface || '—'}${network?.address ? ` · ${network.address}` : ''}`,
      },
      panel: (
        <PortsTable
          ports={data.ports ?? []}
          loading={loading.ports}
          age={ageOf('ports')}
          serverPid={serverPid}
          onRefresh={() => refresh('ports')}
          onKill={requestKill}
        />
      ),
    },
  ]

  return (
    <>
      <Group justify="space-between" align="center" gap="xs" mb="sm" wrap="wrap">
        <Group gap={8} align="center">
          <Button
            size="compact-sm"
            variant="subtle"
            color="gray"
            leftSection={<IconArrowLeft size={13} />}
            onClick={onBack}
          >
            Board
          </Button>
          <Title order={5}>Monitor</Title>
        </Group>

        <Group gap={10} align="center" wrap="wrap">
          <Text size="xs" c="dimmed">
            {system
              ? `${system.hostname} · up ${formatUptime(system.uptime)}`
              : loading.system
                ? 'Reading system…'
                : ''}
          </Text>
          <SegmentedControl
            size="xs"
            value={mode}
            onChange={setMode}
            data={[
              { label: 'Apps', value: 'apps' },
              { label: 'Processes', value: 'procs' },
            ]}
            aria-label="Group top processes by"
          />
          <Button
            size="compact-sm"
            variant="subtle"
            color="gray"
            leftSection={<IconRefresh size={13} />}
            onClick={refreshAll}
            loading={busyAll}
          >
            Refresh all
          </Button>
        </Group>
      </Group>

      {error ? (
        <Alert
          color="red"
          variant="light"
          mb="sm"
          icon={<IconAlertTriangle size={15} />}
          title="Monitor unavailable"
        >
          <Text size="xs">
            {error.status === 401
              ? 'The stored token no longer matches. Paste the current URL in Settings.'
              : error.message}
          </Text>
        </Alert>
      ) : null}

      <Group justify="space-between" align="center" gap="xs" mb={6} wrap="wrap">
        <Group gap={8} align="center">
          <ThemeIcon variant="light" color="gray" size={24} radius="sm">
            <IconCpu size={15} />
          </ThemeIcon>
          <Text size="sm" fw={600}>
            System
          </Text>
          {ageOf('system') ? (
            <Text size="xs" c="dimmed" className="section-age">
              {ageOf('system')}
            </Text>
          ) : null}
        </Group>
        <Tooltip label="Refresh system">
          <ActionIcon
            variant="subtle"
            color="gray"
            loading={loading.system}
            onClick={() => refresh('system')}
            aria-label="Refresh system"
          >
            <IconRefresh size={15} />
          </ActionIcon>
        </Tooltip>
      </Group>

      <div className="monitor-grid">
        {columns.map((column) => (
          <div className="monitor-col" key={column.key}>
            {system ? (
              <MetricCard {...column.card} />
            ) : (
              <Skeleton height={124} radius="md" />
            )}
            {column.panel}
          </div>
        ))}
      </div>

      <Text size="xs" c="dimmed" mt="xs">
        Ports are the TCP listeners owned by your user. Top lists come from ps; RSS counts
        shared frameworks in every process, and CPU is a roughly one-minute average (100% = one
        core). Disk usage is du one level under home, cached for 10 minutes and scanned in the
        background, so the first scan can take a minute. Nothing refreshes on a timer — use a
        section button or Refresh all. Kill sends SIGTERM, then SIGKILL after 2s, and is refused
        for system processes and Local Ops itself.
      </Text>

      <ConfirmKill
        target={pending}
        client={client}
        onClose={() => setPending(null)}
        onSettled={() => {
          refresh('ports')
          refresh('processes')
        }}
      />
    </>
  )
}
