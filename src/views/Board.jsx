import { useMemo, useRef, useState } from 'react'
import { Alert, Button, Group, Modal, Stack, Text } from '@mantine/core'
import { BoardPan } from '../components/BoardPan.jsx'
import { BoardFragment } from '../components/BoardFragment.jsx'
import { ActionDrawer } from '../components/ActionDrawer.jsx'
import { ServiceLogDrawer } from '../components/ServiceLogDrawer.jsx'
import { LauncherConfirmModal } from '../components/LauncherConfirmModal.jsx'
import { useBoardLayout } from '../hooks/useBoardLayout.js'
import { useProjectOpen } from '../hooks/useProjectOpen.js'
import { useChromeStorage } from '../hooks/useChromeStorage.js'
import { useLauncherActions } from '../hooks/useLauncherActions.js'
import { openExternal } from '../lib/extension.js'
import { formatElapsed } from '../lib/tiles.js'
import { laneHeadVisible } from '../lib/layout.js'
import { BOARD_PREFS, BOARD_PREFS_KEY } from '../lib/board.js'

function lastRuns(jobs) {
  const map = new Map()
  for (const job of jobs ?? []) {
    if (!map.has(job.actionId)) map.set(job.actionId, job)
  }
  return map
}

// The board: authored lanes, each a column of closed groups, panning sideways
// instead of scrolling down. All composition comes from the server's layout
// file; this view only draws what it was given.
export function Board({
  data,
  filtered,
  warnings,
  client,
  refresh,
  now,
  busyOps,
  onOp,
  onOpenJobs,
  onClearFilter,
}) {
  const [prefs] = useChromeStorage(BOARD_PREFS_KEY, BOARD_PREFS)
  const [openAction, setOpenAction] = useState(null)
  const [logService, setLogService] = useState(null)
  const [forceService, setForceService] = useState(null)
  const panRef = useRef(null)
  const scrollerRef = useRef(null)

  const launchers = useLauncherActions(client, refresh)
  const projectOpen = useProjectOpen(client)
  const runs = useMemo(() => lastRuns(data?.jobs), [data?.jobs])
  const named = laneHeadVisible(filtered.lanes)
  const { geom, packed } = useBoardLayout({
    panRef,
    scrollerRef,
    lanes: filtered.lanes,
    prefs,
  })

  const action = openAction ? data?.actions?.find((entry) => entry.id === openAction.id) : null
  const running = (data?.jobs ?? []).find((entry) => entry.status === 'running')

  if (!filtered.total) {
    return (
      <Alert color="gray" variant="light">
        <Text size="xs">
          Nothing on the board yet. Add a lane to server/layout.json, or a service, launcher, or
          action to server/actions.mjs.
        </Text>
      </Alert>
    )
  }

  if (filtered.empty) {
    return (
      <Alert color="gray" variant="light" title="No tiles for that type">
        <Text size="xs" mb={8}>
          The selected types do not match any tile on the board.
        </Text>
        <Button size="compact-xs" variant="light" color="orange" onClick={onClearFilter}>
          Clear filter
        </Button>
      </Alert>
    )
  }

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

  return (
    <div className="board-view" data-heads={prefs.heads ?? 'full'} style={layoutStyle}>
      <BoardPan panRef={panRef} scrollerRef={scrollerRef} ariaLabel="Dashboard lanes">
        <div className="board-lanes">
          {packed.lanes.map(({ lane, columns }) => (
            <section className="board-lane" key={lane.id} data-lane={lane.id}>
              {named ? (
                <h2 className="lane-name" aria-hidden={lane.name ? undefined : 'true'}>
                  {lane.name ?? ''}
                </h2>
              ) : null}
              <div className="lane-columns">
                {columns.map((column, index) => (
                  <div className="lane-column" key={`${lane.id}:${index}`}>
                    {column.fragments.map((fragment) => (
                      <BoardFragment
                        key={fragment.key}
                        fragment={fragment}
                        data={data}
                        runs={runs}
                        now={now}
                        busyOps={busyOps}
                        launchers={launchers}
                        projectOpen={projectOpen}
                        onOp={onOp}
                        onOpen={openExternal}
                        onLog={setLogService}
                        onOpenAction={setOpenAction}
                        onForceStop={setForceService}
                      />
                    ))}
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      </BoardPan>

      {warnings?.length ? (
        <p className="board-warning" title={warnings.map((entry) => entry.message).join('\n')}>
          layout: {warnings.length} {warnings.length === 1 ? 'issue' : 'issues'} —{' '}
          {warnings[0].message}
        </p>
      ) : null}

      {launchers.error ? (
        <p className="board-warning" role="alert">
          {launchers.error}
        </p>
      ) : null}

      {projectOpen.error ? (
        <p className="board-warning" role="alert">
          {projectOpen.error}
        </p>
      ) : null}

      {running ? (
        <div className="board-job" role="status" aria-live="polite">
          <span className="spinner" aria-hidden="true" />
          <button type="button" className="board-job-open" onClick={onOpenJobs}>
            <span className="board-job-text">
              {running.label} · {formatElapsed(now - running.startedAt)}
            </span>
            <span className="board-job-go">Jobs →</span>
          </button>
        </div>
      ) : null}

      {action ? (
        <ActionDrawer
          key={action.id}
          action={action}
          client={client}
          state={data}
          refresh={refresh}
          now={now}
          onClose={() => setOpenAction(null)}
        />
      ) : null}

      <ServiceLogDrawer
        opened={Boolean(logService)}
        onClose={() => setLogService(null)}
        service={logService}
        api={client}
        busy={logService ? busyOps[logService.id] : null}
        onForce={() => setForceService(logService)}
      />

      <LauncherConfirmModal
        confirm={launchers.confirm}
        onClose={launchers.closeConfirm}
        onConfirm={launchers.confirmAndRun}
      />

      <Modal
        opened={Boolean(forceService)}
        onClose={() => setForceService(null)}
        title="Force stop?"
        centered
        zIndex={400}
      >
        <Stack gap="sm">
          <Text size="xs">
            SIGKILL does not let AEM flush its repository. Use it only when a normal stop has hung.
          </Text>
          <Group justify="flex-end" gap={6}>
            <Button variant="default" onClick={() => setForceService(null)}>
              Cancel
            </Button>
            <Button
              color="red"
              onClick={() => {
                const target = forceService
                setForceService(null)
                setLogService(null)
                if (target) onOp(target.id, 'stop', { force: true })
              }}
            >
              Force stop
            </Button>
          </Group>
        </Stack>
      </Modal>
    </div>
  )
}
