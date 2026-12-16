import { useMemo, useRef, useState } from 'react'
import {
  ActionIcon,
  Alert,
  Button,
  Group,
  Loader,
  Text,
  ThemeIcon,
  Title,
  Tooltip,
} from '@mantine/core'
import {
  IconAlertTriangle,
  IconChevronRight,
  IconRefresh,
  IconTerminal2,
} from '@tabler/icons-react'
import { useOpsClient, useOpsState, useTicker } from './hooks/useOps.js'
import { useChromeStorage } from './hooks/useChromeStorage.js'
import { useLauncherActions } from './hooks/useLauncherActions.js'
import { useBoardLayout } from './hooks/useBoardLayout.js'
import { useProjectOpen } from './hooks/useProjectOpen.js'
import { AUTO_MAX } from './lib/board.js'
import { CONNECTION_KEY, connectionLabel } from './lib/connection.js'
import { openDashboard } from './lib/extension.js'
import { formatDuration, overallColor } from './lib/format.js'
import { QUICK_TILES } from './lib/popupTiles.js'
import { monogram, tileModel, tileStatus } from './lib/tiles.js'
import { BoardPan } from './components/BoardPan.jsx'
import { LauncherConfirmModal } from './components/LauncherConfirmModal.jsx'
import { MetroTile } from './components/MetroTile.jsx'
import { StatusDot } from './components/StatusDot.jsx'
import { ThemeMenu } from './components/ThemeMenu.jsx'
import { LauncherTile } from './components/tiles/LauncherTile.jsx'
import { ProjectTile } from './components/tiles/ProjectTile.jsx'

const EMPTY = []

// The popup uses the board's own geometry and packing. It has one unnamed lane
// for now: a closed group of pinned tiles, so the popup reads like a home
// fragment (group head, then the 4-unit grid). The unit is the board's auto cap,
// not the 56–104 manual ceiling: a 1×1 tile has to be the same size here as it
// is on the home board, which never draws above 80.
const POPUP_PREFS = { unitMode: 'manual', unit: AUTO_MAX, laneGap: 'auto', heads: 'full' }
const QUICK_GROUP = 'Quick actions'

const QUICK_BY_REF = new Map(QUICK_TILES.map((entry) => [entry.id, entry]))

// The popup is a compact Metro board at 800×600: the same 72px head as the
// dashboard, one lane of pinned quick actions, and the footer. It reads the same
// tokens as the dashboard, so head, lanes, tiles and the pan thumb need no popup
// variant.
export function Popup({ colorScheme, setColorScheme }) {
  const [connection] = useChromeStorage(CONNECTION_KEY, null)
  const client = useOpsClient(connection)
  const { data, error, refresh } = useOpsState(client, 2500)
  const now = useTicker(1000)
  const [busy, setBusy] = useState({})
  const [notice, setNotice] = useState(null)
  const launcherActions = useLauncherActions(client, refresh)
  const projectOpen = useProjectOpen(client)
  const panRef = useRef(null)
  const scrollerRef = useRef(null)

  const running = data?.jobs?.find((entry) => entry.status === 'running')
  const services = data?.services ?? EMPTY
  const launchers = data?.launchers ?? EMPTY

  // Only pin tiles the server can actually resolve, so an unknown id leaves no
  // hole in the packed row.
  const present = useMemo(
    () =>
      QUICK_TILES.filter((entry) => {
        if (entry.kind === 'service') return services.some((item) => item.id === entry.serviceId)
        if (entry.kind === 'launcher') {
          return launchers.some((item) => item.id === entry.launcherId)
        }
        return true
      }),
    [services, launchers],
  )

  const lane = useMemo(
    () => ({
      id: 'quick',
      name: null,
      items: [
        {
          kind: 'group',
          id: 'quick',
          name: QUICK_GROUP,
          tiles: present.map((entry) => ({
            ref: entry.id,
            kind: entry.kind,
            id: entry.id,
            // The packer needs the real footprint: the project door is 2×2,
            // every quick action is 1×1.
            size: entry.project?.size ?? '1x1',
          })),
        },
      ],
    }),
    [present],
  )

  const lanes = useMemo(() => (present.length ? [lane] : EMPTY), [present.length, lane])
  const { geom, packed } = useBoardLayout({
    panRef,
    scrollerRef,
    lanes,
    prefs: POPUP_PREFS,
    publish: false,
  })

  const layoutStyle = geom
    ? {
        '--u': `${geom.u}px`,
        '--gap': `${geom.gap}px`,
        '--lane-gap': `${geom.laneGap}px`,
        '--group-gap': `${geom.groupGap}px`,
        '--head-h': `${geom.headHeight}px`,
        '--lane-head-h': `${geom.laneHeadHeight}px`,
      }
    : undefined

  const pulsing = Boolean(
    Object.keys(busy).length ||
      Object.keys(launcherActions.pending).length ||
      projectOpen.pending,
  )

  const pinnedServices = present
    .filter((entry) => entry.kind === 'service')
    .map((entry) => services.find((item) => item.id === entry.serviceId))
    .filter(Boolean)
  const pinnedLaunchers = present
    .filter((entry) => entry.kind === 'launcher')
    .map((entry) => launchers.find((item) => item.id === entry.launcherId))
    .filter(Boolean)

  // One dot for the pinned block, as on a home fragment: running wins, then a
  // transition, then trouble.
  function pinnedSignal() {
    if (pinnedServices.some((service) => service.state === 'stuck')) {
      return { color: 'red', pulse: false }
    }
    if (
      pulsing ||
      pinnedServices.some(
        (service) => service.state === 'starting' || service.state === 'stopping',
      )
    ) {
      return { color: 'orange', pulse: true }
    }
    if (
      pinnedServices.some((service) => service.state === 'up') ||
      pinnedLaunchers.some((launcher) => launcher.state === 'up')
    ) {
      return { color: 'green', pulse: false }
    }
    return { color: 'gray', pulse: false }
  }

  const groupSignal = pinnedSignal()

  async function onOp(id, op) {
    setBusy((previous) => ({ ...previous, [id]: op }))
    setNotice(null)
    try {
      await client.serviceOp(id, op)
    } catch (err) {
      setNotice(err.message)
    } finally {
      setBusy((previous) => {
        const next = { ...previous }
        delete next[id]
        return next
      })
      refresh()
    }
  }

  function serviceTile(entry, style) {
    const service = services.find((item) => item.id === entry.serviceId)
    if (!service) return null
    const model = tileModel(service)
    const pending = busy[service.id]
    const status = tileStatus(service, now)
    return (
      <MetroTile
        key={entry.id}
        style={style}
        tone={model.tone}
        icon={monogram(service.label)}
        name={service.label}
        verb={entry.verb}
        status={status}
        busy={pending === entry.verb}
        disabled={!model.canRestart || Boolean(pending)}
        onClick={() => onOp(service.id, entry.verb)}
        ariaLabel={`${entry.label}, ${service.label}, ${status.label}${status.detail ? ` ${status.detail}` : ''}`}
        title={`${service.label} · ${status.label}${status.detail ? ` ${status.detail}` : ''}`}
      />
    )
  }

  function launcherTile(entry, style) {
    const launcher = launchers.find((item) => item.id === entry.launcherId)
    if (!launcher) return null
    return (
      <LauncherTile
        key={entry.id}
        style={style}
        launcher={launcher}
        now={now}
        pending={launcherActions.pending[launcher.id]}
        onRun={launcherActions.run}
        onAsk={launcherActions.ask}
      />
    )
  }

  function projectTile(entry, style) {
    const project = entry.project
    return (
      <ProjectTile
        key={entry.id}
        style={style}
        project={project}
        pending={projectOpen.pending === project.id}
        onOpen={projectOpen.open}
      />
    )
  }

  function quickTile(tile) {
    const entry = QUICK_BY_REF.get(tile.ref)
    if (!entry) return null
    const style = {
      gridColumn: `${tile.x + 1} / span ${tile.w}`,
      gridRow: `${tile.r + 1} / span ${tile.h}`,
    }
    if (entry.kind === 'service') return serviceTile(entry, style)
    if (entry.kind === 'launcher') return launcherTile(entry, style)
    if (entry.kind === 'project') return projectTile(entry, style)
    return null
  }

  return (
    <div className="popup">
      <div className="popup-head">
        <button
          type="button"
          className="brand"
          onClick={() => openDashboard()}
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

        <Group gap={8} ml="auto" wrap="nowrap">
          <StatusDot color={overallColor(services)} pulse={pulsing} />
          <Text size="xs" c="dimmed">
            {connection ? connectionLabel(connection) : 'not paired'}
          </Text>
          <Tooltip label="Refresh now">
            <ActionIcon variant="subtle" color="gray" onClick={refresh} aria-label="Refresh">
              <IconRefresh size={15} />
            </ActionIcon>
          </Tooltip>
          <ThemeMenu colorScheme={colorScheme} onChange={setColorScheme} />
        </Group>
      </div>

      <div className="popup-body" data-board={present.length ? 'true' : undefined}>
        {!connection ? (
          <div className="popup-state">
            <Text size="xs" c="dimmed" mb={10}>
              Not connected. The dashboard walks you through pairing with the local server.
            </Text>
            <Button
              variant="filled"
              color="orange"
              onClick={() => openDashboard('settings')}
            >
              Set up connection
            </Button>
          </div>
        ) : error ? (
          <div className="popup-state">
            <Alert
              color="red"
              variant="light"
              icon={<IconAlertTriangle size={15} />}
              title={error.status === 401 ? 'Token rejected' : 'Server unreachable'}
              mb={8}
            >
              <Text size="xs">
                {error.status === 401
                  ? 'The stored token no longer matches. Paste the current URL in Settings.'
                  : 'Is `npm run server` running in the project folder?'}
              </Text>
            </Alert>
            <Group gap={6}>
              <Button
                variant="filled"
                color="red"
                onClick={() => {
                  if (error.status === 401) openDashboard('settings')
                  else refresh()
                }}
              >
                {error.status === 401 ? 'Settings' : 'Retry'}
              </Button>
            </Group>
          </div>
        ) : !data ? (
          <div className="popup-loading">
            <Loader size={14} color="orange" />
          </div>
        ) : present.length ? (
          <div
            className="board-view popup-board"
            data-heads="full"
            style={layoutStyle}
          >
            <BoardPan panRef={panRef} scrollerRef={scrollerRef} ariaLabel="Popup tiles">
              <div className="board-lanes">
                {packed.lanes.map(({ lane: placedLane, columns }) => (
                  <section className="board-lane" key={placedLane.id}>
                    {placedLane.name ? (
                      <h2 className="lane-name">{placedLane.name}</h2>
                    ) : null}
                    <div className="lane-columns">
                      {columns.map((column, index) => (
                        <div className="lane-column" key={`${placedLane.id}:${index}`}>
                          {column.fragments.map((fragment) => (
                            <section
                              className="board-fragment"
                              key={fragment.key}
                              data-continued={fragment.continued ? 'true' : undefined}
                            >
                              {fragment.head ? (
                                <header className="group-head">
                                  <StatusDot
                                    color={groupSignal.color}
                                    pulse={groupSignal.pulse}
                                  />
                                  <span className="group-title">{fragment.name}</span>
                                  {fragment.continued ? null : (
                                    <span className="group-port">
                                      {present.length} pinned
                                    </span>
                                  )}
                                </header>
                              ) : fragment.reserve ? (
                                <div className="group-head" aria-hidden="true" />
                              ) : null}
                              <div
                                className="fragment-grid"
                                style={{
                                  gridTemplateRows: `repeat(${fragment.rows}, var(--u))`,
                                }}
                              >
                                {fragment.tiles.map(quickTile)}
                              </div>
                            </section>
                          ))}
                        </div>
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            </BoardPan>
          </div>
        ) : (
          <div className="popup-state">
            <Text size="xs" c="dimmed">
              None of the pinned tiles are configured on the server.
            </Text>
          </div>
        )}
      </div>

      {notice || launcherActions.error || projectOpen.error ? (
        <Text size="xs" c="red" px={24} pb={6}>
          {notice ?? launcherActions.error ?? projectOpen.error}
        </Text>
      ) : null}

      {running ? (
        <div
          className="job-strip"
          role="button"
          tabIndex={0}
          onClick={() => openDashboard('jobs')}
          onKeyDown={(event) => event.key === 'Enter' && openDashboard('jobs')}
        >
          <Loader size={9} color="blue" />
          <span>
            {running.label} · {formatDuration(now - running.startedAt)}
          </span>
        </div>
      ) : null}

      <div className="popup-foot">
        <button type="button" className="popup-link" onClick={() => openDashboard()}>
          Open dashboard
          <IconChevronRight size={13} />
        </button>
      </div>

      <LauncherConfirmModal
        confirm={launcherActions.confirm}
        onClose={launcherActions.closeConfirm}
        onConfirm={launcherActions.confirmAndRun}
      />
    </div>
  )
}
