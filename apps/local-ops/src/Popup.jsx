import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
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
  IconDevices,
  IconLayoutGrid,
  IconPhoto,
  IconRefresh,
  IconTerminal2,
} from '@tabler/icons-react'
import { useOpsClient, useOpsState, useTicker } from './hooks/useOps.js'
import { useChromeStorage } from './hooks/useChromeStorage.js'
import { useDeviceCatalog } from './hooks/useDeviceCatalog.js'
import { useLauncherActions } from './hooks/useLauncherActions.js'
import { useBoardLayout } from './hooks/useBoardLayout.js'
import { useLinkOpen } from './hooks/useLinkOpen.js'
import { useProjectOpen } from './hooks/useProjectOpen.js'
import { AUTO_MAX } from './lib/board.js'
import { CONNECTION_KEY, connectionLabel } from './lib/connection.js'
import { useAutoConnection } from './hooks/useAutoConnection.js'
import { sendDeviceMessage } from './lib/devices/client.js'
import { activeTabInfo, openDashboard } from './lib/extension.js'
import { aemLane } from './lib/aemLane.js'
import { DevicePanel } from './components/devices/DevicePanel.jsx'
import { MediaView } from './components/media/MediaView.jsx'
import { formatDuration, overallColor } from './lib/format.js'
import {
  DEVICE_GROUP_ID,
  MEDIA_GROUP_ID,
  MEDIA_LINKS,
  QUICK_TILES,
  toolLane,
} from './lib/popupTiles.js'
import { monogram, tileModel, tileStatus } from './lib/tiles.js'
import { BoardPan } from './components/BoardPan.jsx'
import { LauncherConfirmModal } from './components/LauncherConfirmModal.jsx'
import { MetroTile } from './components/MetroTile.jsx'
import { StatusDot } from './components/StatusDot.jsx'
import { ThemeMenu } from './components/ThemeMenu.jsx'
import { AemTile } from './components/tiles/AemTile.jsx'
import { DeviceTile } from './components/tiles/DeviceTile.jsx'
import { LauncherTile } from './components/tiles/LauncherTile.jsx'
import { LinkTile } from './components/tiles/LinkTile.jsx'
import { ProjectTile } from './components/tiles/ProjectTile.jsx'

const EMPTY = []

// The popup uses the board's own geometry and packing. Three unnamed lanes: the
// pinned quick actions, the breakpoint widths and the media links, then the AEM
// destinations when the front tab is an AEM page. Every
// block is a closed group, so the popup reads like a home fragment (group head,
// then the 4-unit grid). The unit is the board's auto cap, not the 56–104
// manual ceiling: a 1×1 tile has to be the same size here as it is on the home
// board, which never draws above 80.
const POPUP_PREFS = { unitMode: 'manual', unit: AUTO_MAX, laneGap: 'auto', heads: 'full' }
const QUICK_GROUP = 'Quick actions'

// The popup remembers whether it opens on the board, the device tester or the
// media list. localStorage is synchronous, so the first paint is already the
// right view.
const VIEW_KEY = 'ops.view'
const VIEWS = new Set(['links', 'devices', 'media'])

// The pan remembers the lane the reader left, for the next time the popup
// opens. The dashboard's board keeps no such key: it is a page, not a glance.
const PAN_KEY = 'ops.pan'

function initialView() {
  try {
    const param = new URLSearchParams(window.location.search).get('view')
    if (VIEWS.has(param)) return param
    const stored = window.localStorage.getItem(VIEW_KEY)
    return VIEWS.has(stored) ? stored : 'links'
  } catch {
    return 'links'
  }
}

const QUICK_BY_REF = new Map(QUICK_TILES.map((entry) => [entry.id, entry]))
const LINK_BY_REF = new Map(MEDIA_LINKS.map((link) => [`link:${link.id}`, link]))

// The popup is a compact Metro board at 800×600: the same 72px head as the
// dashboard, the quick actions and the tool groups, and the footer. It reads
// the same tokens as the dashboard, so head, lanes, tiles and the pan thumb
// need no popup variant.
export function Popup({ colorScheme, setColorScheme }) {
  const [connection, setConnection, connectionReady] = useChromeStorage(CONNECTION_KEY, undefined)
  useAutoConnection(connection, connectionReady, setConnection)

  const client = useOpsClient(connection)
  const { data, error, refresh } = useOpsState(client, 2500)
  const now = useTicker(1000)
  const [busy, setBusy] = useState({})
  const [notice, setNotice] = useState(null)
  const [view, setView] = useState(initialView)
  const [targetTabId, setTargetTabId] = useState(null)
  const [tabUrl, setTabUrl] = useState(null)
  const [tabResolved, setTabResolved] = useState(false)
  const [deviceActive, setDeviceActive] = useState(null)
  const [deviceBusy, setDeviceBusy] = useState(null)
  const [devicePlatform, setDevicePlatform] = useState(null)
  const { catalog: deviceCatalog } = useDeviceCatalog()
  const launcherActions = useLauncherActions(client, refresh)
  const linkOpen = useLinkOpen(client)
  const projectOpen = useProjectOpen(client)
  const panRef = useRef(null)
  const scrollerRef = useRef(null)

  const running = data?.jobs?.find((entry) => entry.status === 'running')
  const services = data?.services ?? EMPTY
  const launchers = data?.launchers ?? EMPTY

  // The size lane, the tester and the media list all target the tab behind the
  // popup. An action popup is not itself a tab, so the active tab is the page
  // the user is looking at. Resolve it once, on open, for all three entry
  // points; the AEM lane also reads its URL, which the same click's activeTab
  // grant exposes.
  useEffect(() => {
    let alive = true
    activeTabInfo().then(({ id, url }) => {
      if (!alive) return
      setTargetTabId(id)
      setTabUrl(url)
      setTabResolved(true)
    })
    return () => {
      alive = false
    }
  }, [])

  // Window mode estimates the browser chrome from the platform, so the lane
  // needs the same OS reading the tester uses.
  useEffect(() => {
    let alive = true
    sendDeviceMessage({ type: 'device:platform' }).then((response) => {
      if (alive && response?.ok) setDevicePlatform(response.os)
    })
    return () => {
      alive = false
    }
  }, [])

  const loadDeviceState = useCallback(async () => {
    if (targetTabId == null) return
    const response = await sendDeviceMessage({
      type: 'device:state',
      tabId: targetTabId,
    })
    if (response?.ok) setDeviceActive(response.state)
  }, [targetTabId])

  // Re-read on return from the tester: a size applied there must light the
  // matching board tile too.
  useEffect(() => {
    loadDeviceState()
  }, [loadDeviceState, view])

  function changeView(next) {
    setView(next)
    try {
      window.localStorage.setItem(VIEW_KEY, next)
    } catch {
      // Private modes can refuse storage; the in-memory view still works.
    }
  }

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

  const sizeGroup = useMemo(
    () =>
      deviceCatalog?.groups.find((group) => group.id === DEVICE_GROUP_ID) ??
      null,
    [deviceCatalog],
  )
  const sizePresets = useMemo(
    () => (sizeGroup?.presets ?? EMPTY).filter((preset) => !preset.hidden),
    [sizeGroup],
  )
  const sizeByRef = useMemo(
    () => new Map(sizePresets.map((preset) => [preset.id, preset])),
    [sizePresets],
  )
  const sizeActive =
    sizePresets.find((preset) => preset.id === deviceActive?.presetId) ?? null
  const sizeSignal = sizeActive
    ? { color: 'green', pulse: false }
    : { color: 'gray', pulse: false }
  const linkSignal = linkOpen.error
    ? { color: 'red', pulse: false }
    : linkOpen.pending
      ? { color: 'orange', pulse: true }
      : { color: 'gray', pulse: false }
  const toolsLane = useMemo(
    () => toolLane(sizePresets, sizeGroup?.label),
    [sizePresets, sizeGroup],
  )

  // The AEM lane mirrors the AEM Jump popup for whichever author page is in the
  // front tab. It stays on the board when that tab is not AEM: the groups keep
  // their shape, with the destinations that only work on an author page dimmed.
  const aem = useMemo(
    () => (tabResolved ? aemLane(tabUrl ?? '') : null),
    [tabResolved, tabUrl],
  )
  const aemLinks = aem?.links ?? new Map()
  const aemCounts = aem?.counts ?? new Map()

  const lanes = useMemo(
    () => [present.length ? lane : null, toolsLane, aem?.lane].filter(Boolean),
    [present.length, lane, toolsLane, aem],
  )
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

  // Each group heads its own little domain: the quick actions report services
  // and browsers, the sizes report the live window, the media links report the
  // last open, the AEM groups report how many of their destinations this URL
  // supports. The lanes are unnamed, so the dot belongs to the group head.
  function fragmentSignal(groupId) {
    if (groupId === DEVICE_GROUP_ID) return sizeSignal
    if (groupId === MEDIA_GROUP_ID) return linkSignal
    const counts = aemCounts.get(groupId)
    if (counts) {
      if (counts.available === counts.total) return { color: 'green', pulse: false }
      if (counts.available > 0) return { color: 'orange', pulse: false }
      return { color: 'gray', pulse: false }
    }
    return groupSignal
  }

  function fragmentPort(groupId) {
    if (groupId === DEVICE_GROUP_ID) {
      return sizeActive
        ? `${sizeActive.width} live · approx`
        : `${sizePresets.length} sizes`
    }
    if (groupId === MEDIA_GROUP_ID) return `${MEDIA_LINKS.length} links`
    const counts = aemCounts.get(groupId)
    if (counts) return `${counts.available}/${counts.total}`
    return `${present.length} pinned`
  }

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

  // The size lane resizes the real browser window, like Window mode in the
  // tester: no debugger attach, no mobile UA, no reload. Window bounds include
  // the browser chrome, so the viewport is approximate by design and the popup
  // usually closes on the resize — reopen it to see the live tile.
  async function applySize(preset) {
    // One resize at a time: a second click while a window is being resized
    // would race the first plan.
    if (deviceBusy) return
    if (targetTabId == null) {
      setNotice('Open the popup on a page before resizing the window.')
      return
    }

    setDeviceBusy(preset.id)
    setNotice(null)

    if (deviceActive?.presetId === preset.id) {
      const response = await sendDeviceMessage({
        type: 'device:reset',
        tabId: targetTabId,
      })
      setDeviceBusy(null)
      if (!response?.ok) {
        setNotice(response?.error ?? 'Could not reset the window size.')
        return
      }
      setDeviceActive(null)
      return
    }

    const response = await sendDeviceMessage({
      type: 'device:apply',
      tabId: targetTabId,
      preset,
      mode: 'window',
      orientation: 'portrait',
      applyMobileUA: false,
      reload: false,
      platform: devicePlatform,
      availWidth: window.screen.availWidth,
      availHeight: window.screen.availHeight,
    })
    setDeviceBusy(null)
    if (!response?.ok) {
      setNotice(response?.error ?? 'Could not apply the device size.')
      return
    }
    setDeviceActive(response.state)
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

  function boardTile(tile) {
    const style = {
      gridColumn: `${tile.x + 1} / span ${tile.w}`,
      gridRow: `${tile.r + 1} / span ${tile.h}`,
    }
    if (tile.kind === 'link') {
      const link = LINK_BY_REF.get(tile.ref)
      if (!link) return null
      return (
        <LinkTile
          key={tile.ref}
          link={link}
          pending={linkOpen.pending === link.id}
          onOpen={linkOpen.open}
          style={style}
        />
      )
    }
    if (tile.kind === 'aem') {
      const link = aemLinks.get(tile.ref)
      if (!link) return null
      return <AemTile key={tile.ref} link={link} style={style} />
    }
    if (tile.kind === 'device') {
      const preset = sizeByRef.get(tile.ref)
      if (!preset) return null
      return (
        <DeviceTile
          key={tile.ref}
          preset={preset}
          active={deviceActive?.presetId === preset.id}
          busy={deviceBusy === preset.id}
          onActivate={applySize}
          style={style}
        />
      )
    }
    const entry = QUICK_BY_REF.get(tile.ref)
    if (!entry) return null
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

      <div
        className="popup-body"
        data-view={view}
        data-board={
          view === 'links' && lanes.length ? 'true' : undefined
        }
      >
        {view === 'devices' ? (
          <DevicePanel tabId={targetTabId} />
        ) : view === 'media' ? (
          <MediaView tabId={targetTabId} />
        ) : !connection ? (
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
        ) : lanes.length ? (
          <div
            className="board-view popup-board"
            data-heads="full"
            style={layoutStyle}
          >
            <BoardPan
              panRef={panRef}
              scrollerRef={scrollerRef}
              ariaLabel="Popup tiles"
              storageKey={PAN_KEY}
            >
              <div className="board-lanes">
                {packed.lanes.map(({ lane: placedLane, columns }) => {
                  return (
                    <section className="board-lane" key={placedLane.id}>
                      {placedLane.name ? (
                        <h2 className="lane-name">{placedLane.name}</h2>
                      ) : null}
                      <div className="lane-columns">
                        {columns.map((column, index) => (
                          <div className="lane-column" key={`${placedLane.id}:${index}`}>
                            {column.fragments.map((fragment) => {
                              const signal = fragmentSignal(fragment.id)
                              const counts = aemCounts.get(fragment.id)
                              return (
                                <section
                                  className="board-fragment"
                                  key={fragment.key}
                                  data-continued={fragment.continued ? 'true' : undefined}
                                >
                                  {fragment.head ? (
                                    <header className="group-head">
                                      <StatusDot
                                        color={signal.color}
                                        pulse={signal.pulse}
                                      />
                                      <span className="group-title">{fragment.name}</span>
                                      {fragment.continued ? null : (
                                        <span
                                          className="group-port"
                                          data-count={counts ? 'true' : undefined}
                                          data-tone={
                                            counts
                                              ? counts.available === counts.total
                                                ? 'full'
                                                : counts.available > 0
                                                  ? 'partial'
                                                  : 'none'
                                              : undefined
                                          }
                                        >
                                          {fragmentPort(fragment.id)}
                                        </span>
                                      )}
                                    </header>
                                  ) : fragment.reserve ? (
                                    <div className="group-head" aria-hidden="true" />
                                  ) : null}
                                  <div
                                    className="fragment-grid"
                                    style={{
                                      gridTemplateRows: `repeat(${fragment.rows}, var(--half))`,
                                    }}
                                  >
                                    {fragment.tiles.map(boardTile)}
                                  </div>
                                </section>
                              )
                            })}
                          </div>
                        ))}
                      </div>
                    </section>
                  )
                })}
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

      {notice || launcherActions.error || linkOpen.error || projectOpen.error ? (
        <Text size="xs" c="red" px={24} pb={6}>
          {notice ?? launcherActions.error ?? linkOpen.error ?? projectOpen.error}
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
        <div className="popup-views" role="group" aria-label="Popup view">
          <button
            type="button"
            className="popup-link"
            data-active={view === 'links' ? 'true' : undefined}
            aria-pressed={view === 'links'}
            onClick={() => changeView('links')}
          >
            <IconLayoutGrid size={13} />
            Tiles
          </button>
          <button
            type="button"
            className="popup-link"
            data-active={view === 'devices' ? 'true' : undefined}
            aria-pressed={view === 'devices'}
            onClick={() => changeView('devices')}
          >
            <IconDevices size={13} />
            Device sizes
          </button>
          <button
            type="button"
            className="popup-link"
            data-active={view === 'media' ? 'true' : undefined}
            aria-pressed={view === 'media'}
            onClick={() => changeView('media')}
          >
            <IconPhoto size={13} />
            Media
          </button>
        </div>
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
