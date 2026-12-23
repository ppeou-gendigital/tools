import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ActionIcon,
  Alert,
  Badge,
  Button,
  Group,
  MultiSelect,
  Paper,
  Text,
  ThemeIcon,
  Tooltip,
  Title,
} from '@mantine/core'
import {
  IconAlertTriangle,
  IconFilter,
  IconFolders,
  IconGauge,
  IconHome,
  IconListDetails,
  IconRefresh,
  IconSettings,
  IconTerminal2,
} from '@tabler/icons-react'
import { useOpsClient, useOpsState, useTicker } from './hooks/useOps.js'
import { useChromeStorage } from './hooks/useChromeStorage.js'
import { CONNECTION_KEY, connectionLabel } from './lib/connection.js'
import { useAutoConnection } from './hooks/useAutoConnection.js'
import { extensionAvailable } from './lib/extension.js'
import { ext } from './lib/webext.js'
import { overallColor } from './lib/format.js'
import { normalizeSelection } from './lib/categories.js'
import { filterLayout, layoutFromState } from './lib/layout.js'
import { ConnectionGate } from './components/ConnectionGate.jsx'
import { StatusDot } from './components/StatusDot.jsx'
import { ThemeMenu } from './components/ThemeMenu.jsx'
import { Board } from './views/Board.jsx'
import { JobsView } from './views/JobsView.jsx'
import { MonitorView } from './views/MonitorView.jsx'
import { ProjectsView } from './views/ProjectsView.jsx'
import { SettingsView } from './views/SettingsView.jsx'

const VIEWS = new Set(['board', 'jobs', 'settings', 'monitor', 'projects'])
// Old links (the popup's storage key, and ?tab= from earlier versions) still
// arrive; the tabs are gone, so map their intent onto the four views.
const LEGACY_TAB = {
  services: 'board',
  actions: 'board',
  jobs: 'jobs',
  settings: 'settings',
  monitor: 'monitor',
}
const TYPES_KEY = 'ops.categories'

function viewFromHash() {
  if (typeof window === 'undefined') return 'board'
  const hash = window.location.hash.replace(/^#/, '')
  return VIEWS.has(hash) ? hash : 'board'
}

export function Dashboard({ colorScheme, setColorScheme }) {
  const [connection, setConnection, connectionReady] = useChromeStorage(CONNECTION_KEY, undefined)
  const [types, setTypes] = useChromeStorage(TYPES_KEY, [])
  const [view, setView] = useState(viewFromHash)
  const [busyOps, setBusyOps] = useState({})
  const [notice, setNotice] = useState(null)
  const settingsDirty = useRef(false)

  const reportSettingsDirty = useCallback((value) => {
    settingsDirty.current = Boolean(value)
  }, [])

  useAutoConnection(connection, connectionReady, setConnection)

  const client = useOpsClient(connection)
  const { data, error, loading, refresh } = useOpsState(client, 2500)
  const now = useTicker(1000)

  function navigate(next) {
    const target = VIEWS.has(next) ? next : 'board'
    if (
      view === 'settings' &&
      target !== 'settings' &&
      settingsDirty.current &&
      !window.confirm('Discard the unsaved Projects changes?')
    ) {
      return
    }
    setView(target)
    try {
      const params = new URLSearchParams(window.location.search)
      params.delete('tab')
      const query = params.toString()
      const url = `${window.location.pathname}${query ? `?${query}` : ''}${
        target === 'board' ? '' : `#${target}`
      }`
      window.history.replaceState(null, '', url)
    } catch {
      // history is unavailable in some preview contexts; the state still moved.
    }
  }

  // The popup sets ops.openTab before opening this page; older builds used
  // ?tab=. Both now land on one of the three views.
  useEffect(() => {
    const fromQuery = new URLSearchParams(window.location.search).get('tab')
    if (LEGACY_TAB[fromQuery]) {
      navigate(LEGACY_TAB[fromQuery])
      return
    }
    if (!extensionAvailable()) return
    const local = ext.storage?.local
    if (!local) return
    local
      .get('ops.openTab')
      .then((stored) => {
        const requested = LEGACY_TAB[stored?.['ops.openTab']]
        if (requested) {
          navigate(requested)
          local.remove('ops.openTab')
        }
      })
      .catch(() => {})
  }, [])

  useEffect(() => {
    function onHashChange() {
      setView(viewFromHash())
    }
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  function saveConnection(next) {
    setConnection(next)
  }

  function forgetConnection() {
    setConnection(null)
  }

  async function onOp(id, op, body) {
    setBusyOps((previous) => ({ ...previous, [id]: op }))
    setNotice(null)
    try {
      await client.serviceOp(id, op, body)
    } catch (err) {
      setNotice(err.message)
    } finally {
      window.setTimeout(() => {
        setBusyOps((previous) => {
          const next = { ...previous }
          delete next[id]
          return next
        })
      }, 400)
      refresh()
    }
  }

  const categories = data?.categories ?? []
  const selected = normalizeSelection(types, categories)
  const layout = layoutFromState(data)
  const filtered = filterLayout(layout.lanes, selected)
  const runningJobs = (data?.jobs ?? []).filter((entry) => entry.status === 'running')
  const overall = !connection ? 'gray' : error ? 'red' : overallColor(data?.services)

  return (
    <div className="page" data-view={view}>
      <div className="page-inner">
        <div className="page-head">
          <button
            type="button"
            className="brand"
            onClick={() => navigate('board')}
            aria-label="Local Ops board"
          >
            <ThemeIcon variant="filled" color="orange" size={28} radius="md">
              <IconTerminal2 size={17} stroke={2} />
            </ThemeIcon>
            <span className="brand-text">
              <Title order={4} lh={1.1}>
                Local Ops
              </Title>
              <Text size="xs" c="dimmed">
                Local instances, debug browsers, and system health
              </Text>
            </span>
          </button>

          {connection ? (
            <div className="head-tools">
              {view === 'board' ? (
                <MultiSelect
                  className="head-types"
                  size="xs"
                  aria-label="Filter widgets by type"
                  placeholder="All types"
                  leftSection={<IconFilter size={13} />}
                  data={categories}
                  value={selected}
                  onChange={(next) => setTypes(normalizeSelection(next, categories))}
                  clearable
                  comboboxProps={{ withinPortal: true }}
                />
              ) : null}

              <Button
                size="compact-sm"
                variant={view === 'board' ? 'light' : 'subtle'}
                color={view === 'board' ? 'orange' : 'gray'}
                leftSection={<IconHome size={14} />}
                onClick={() => navigate('board')}
              >
                Home
              </Button>

              <Button
                size="compact-sm"
                variant={view === 'projects' ? 'light' : 'subtle'}
                color={view === 'projects' ? 'orange' : 'gray'}
                leftSection={<IconFolders size={14} />}
                onClick={() => navigate('projects')}
              >
                Projects
              </Button>

              <Button
                size="compact-sm"
                variant={view === 'monitor' ? 'light' : 'subtle'}
                color={view === 'monitor' ? 'orange' : 'gray'}
                leftSection={<IconGauge size={14} />}
                onClick={() => navigate('monitor')}
              >
                Monitor
              </Button>

              <Button
                size="compact-sm"
                variant={view === 'jobs' ? 'light' : 'subtle'}
                color={view === 'jobs' ? 'orange' : 'gray'}
                leftSection={<IconListDetails size={14} />}
                onClick={() => navigate('jobs')}
              >
                Jobs
                {runningJobs.length ? (
                  <Badge ml={6} size="xs" variant="filled" color="blue">
                    {runningJobs.length}
                  </Badge>
                ) : null}
              </Button>

              <Button
                size="compact-sm"
                variant={view === 'settings' ? 'light' : 'subtle'}
                color={view === 'settings' ? 'orange' : 'gray'}
                leftSection={<IconSettings size={14} />}
                onClick={() => navigate('settings')}
              >
                Settings
              </Button>
            </div>
          ) : null}

          <Group gap={8} ml="auto" wrap="nowrap">
            <StatusDot color={overall} pulse={loading && Boolean(client)} />
            <Text size="xs" c="dimmed">
              {connectionLabel(connection)}
            </Text>
            <Tooltip label="Refresh now">
              <ActionIcon variant="subtle" color="gray" onClick={refresh} aria-label="Refresh">
                <IconRefresh size={15} />
              </ActionIcon>
            </Tooltip>
            <ThemeMenu colorScheme={colorScheme} onChange={setColorScheme} />
          </Group>
        </div>

        {!connection ? (
          <Paper withBorder radius="md" p="md">
            <ConnectionGate onSave={saveConnection} />
          </Paper>
        ) : (
          <>
            {error ? (
              <Alert
                color="red"
                variant="light"
                mb="sm"
                icon={<IconAlertTriangle size={15} />}
                title={error.status === 401 ? 'Token rejected' : 'Server unreachable'}
              >
                <Group justify="space-between" align="center" gap="sm">
                  <Text size="xs">
                    {error.status === 401
                      ? 'The stored token no longer matches. Paste the current URL in Settings.'
                      : 'Is `npm run server` running in the project folder?'}
                  </Text>
                  <Button
                    size="compact-xs"
                    variant="light"
                    color="red"
                    onClick={() => (error.status === 401 ? navigate('settings') : refresh())}
                  >
                    {error.status === 401 ? 'Fix token' : 'Retry'}
                  </Button>
                </Group>
              </Alert>
            ) : null}

            {notice ? (
              <Alert color="orange" variant="light" mb="sm" p={6}>
                <Text size="xs">{notice}</Text>
              </Alert>
            ) : null}

            {view === 'board' ? (
              <Board
                data={data}
                filtered={filtered}
                warnings={layout.warnings}
                client={client}
                refresh={refresh}
                now={now}
                busyOps={busyOps}
                onOp={onOp}
                onOpenJobs={() => navigate('jobs')}
                onClearFilter={() => setTypes([])}
              />
            ) : view === 'jobs' ? (
              <JobsView jobs={data?.jobs} client={client} onBack={() => navigate('board')} />
            ) : view === 'settings' ? (
              <SettingsView
                connection={connection}
                onSave={saveConnection}
                onForget={forgetConnection}
                client={client}
                server={data?.server}
                onBack={() => navigate('board')}
                onDirtyChange={reportSettingsDirty}
              />
            ) : view === 'projects' ? (
              <ProjectsView client={client} onBack={() => navigate('board')} />
            ) : (
              <MonitorView client={client} onBack={() => navigate('board')} />
            )}
          </>
        )}
      </div>
    </div>
  )
}
