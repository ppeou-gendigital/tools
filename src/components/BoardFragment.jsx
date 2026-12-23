import { Menu } from '@mantine/core'
import { IconExternalLink, IconSkull } from '@tabler/icons-react'
import { StatusDot } from './StatusDot.jsx'
import { ServiceTile } from './tiles/ServiceTile.jsx'
import { LauncherTile } from './tiles/LauncherTile.jsx'
import { ActionTile } from './tiles/ActionTile.jsx'
import { ProjectTile } from './tiles/ProjectTile.jsx'
import { launcherModel } from '../lib/launchers.js'
import { entityFor } from '../lib/layout.js'
import { tileModel } from '../lib/tiles.js'

const DOT = { up: 'green', starting: 'orange', stuck: 'red', stopping: 'gray', down: 'gray' }

function unique(list) {
  const seen = new Map()
  for (const entry of list) if (entry && !seen.has(entry.id)) seen.set(entry.id, entry)
  return [...seen.values()]
}

// Which dot the head wears, and whether the group is doing something: one
// running or broken entity is enough to colour the whole block.
function groupSignal(tiles, data, now, pending) {
  const services = unique(
    tiles.filter((tile) => tile.kind === 'service').map((tile) => entityFor(data, tile)),
  )
  const launchers = unique(
    tiles.filter((tile) => tile.kind === 'launcher').map((tile) => entityFor(data, tile)),
  )
  const actions = unique(
    tiles.filter((tile) => tile.kind === 'action').map((tile) => entityFor(data, tile)),
  )

  const busyLauncher = launchers.some((launcher) => pending[launcher.id])
  const runningAction = actions.some((action) =>
    (data?.jobs ?? []).some((job) => job.actionId === action.id && job.status === 'running'),
  )

  const tones = services.map((service) => tileModel(service).tone)
  if (tones.includes('starting') || busyLauncher || runningAction) {
    return { color: 'orange', pulse: true }
  }
  if (tones.includes('stuck')) return { color: 'red', pulse: false }
  if (tones.includes('up')) return { color: 'green', pulse: false }
  if (launchers.some((launcher) => launcherModel(launcher, now).tone === 'yellow')) {
    return { color: 'yellow', pulse: false }
  }
  if (launchers.some((launcher) => launcher.state === 'up')) return { color: 'green', pulse: false }
  return { color: 'gray', pulse: false }
}

// The aside is the one piece of group-level information worth a line: an AEM
// port, or how many things the block holds.
function groupAside(tiles, data) {
  const services = unique(
    tiles.filter((tile) => tile.kind === 'service').map((tile) => entityFor(data, tile)),
  )
  if (services.length === 1) return `port ${services[0].port}`
  return null
}

// Group-level problems, printed in a named group's head in place of the aside.
// The head line is already reserved, so a long error never adds a row.
function groupProblems(tiles, data) {
  return unique(
    tiles.filter((tile) => tile.kind === 'service').map((tile) => entityFor(data, tile)),
  )
    .map((service) => ({
      id: service.id,
      text: service.lastError || (service.cwdOk === false ? 'AEM SDK folder not found' : null),
    }))
    .filter((entry) => entry.text)
}

function GroupMenu({ tiles, data, now, pending, launchers, onOpen, onForceStop }) {
  const services = unique(
    tiles.filter((tile) => tile.kind === 'service').map((tile) => entityFor(data, tile)),
  )
  const browsers = unique(
    tiles.filter((tile) => tile.kind === 'launcher').map((tile) => entityFor(data, tile)),
  )

  if (!services.length && !browsers.length) return null

  return (
    <Menu position="bottom-end" width={210} withinPortal shadow="md">
      <Menu.Target>
        <button type="button" className="group-kebab" aria-label="More actions for this group">
          ⋯
        </button>
      </Menu.Target>
      <Menu.Dropdown>
        {services.map((service) => (
          <div key={service.id}>
            {service.links?.length ? (
              <>
                <Menu.Label>{service.label}</Menu.Label>
                {service.links.map((link) => (
                  <Menu.Item
                    key={link.href}
                    leftSection={<IconExternalLink size={13} />}
                    onClick={() => onOpen(link.href)}
                  >
                    {link.label}
                  </Menu.Item>
                ))}
              </>
            ) : null}
            <Menu.Item
              color="red"
              leftSection={<IconSkull size={14} />}
              disabled={service.state === 'down'}
              onClick={() => onForceStop(service)}
            >
              Force stop {services.length > 1 || browsers.length ? service.label : ''}
            </Menu.Item>
          </div>
        ))}

        {browsers.length ? (
          <>
            <Menu.Label>Browsers</Menu.Label>
            {browsers.map((launcher) => {
              const model = launcherModel(pending[launcher.id] ? { ...launcher, busy: pending[launcher.id] } : launcher, now)
              return (
                <Menu.Item
                  key={launcher.id}
                  color="red"
                  disabled={launcher.state !== 'up' || Boolean(model.busy)}
                  onClick={() => launchers.ask(launcher, 'quit')}
                >
                  Quit {browsers.length > 1 ? launcher.label : 'browser'}
                </Menu.Item>
              )
            })}
          </>
        ) : null}
      </Menu.Dropdown>
    </Menu>
  )
}

// One fragment is one column of one group: a head (when named) over a 4-unit
// grid with its tiles at their packed positions.
export function BoardFragment({
  fragment,
  data,
  runs,
  now,
  busyOps,
  launchers,
  projectOpen,
  onOp,
  onOpen,
  onLog,
  onOpenAction,
  onForceStop,
}) {
  const signal = groupSignal(fragment.tiles, data, now, launchers.pending)
  const aside = groupAside(fragment.tiles, data)
  const problems = groupProblems(fragment.tiles, data)

  return (
    <section className="board-fragment" data-continued={fragment.continued ? 'true' : undefined}>
      {fragment.head ? (
        <header className="group-head">
          <StatusDot color={signal.color} pulse={signal.pulse} />
          <span className="group-title">{fragment.name}</span>
          {/* A problem takes the aside's place: it is the line worth reading,
              and the head is the only text that never costs a row. */}
          {problems.length ? (
            <span
              className="group-error"
              role="status"
              title={problems.map((problem) => problem.text).join('\n')}
            >
              {problems[0].text}
              {problems.length > 1 ? ` +${problems.length - 1}` : ''}
            </span>
          ) : aside ? (
            <span className="group-port">{aside}</span>
          ) : null}
          {fragment.continued ? null : (
            <GroupMenu
              tiles={fragment.tiles}
              data={data}
              now={now}
              pending={launchers.pending}
              launchers={launchers}
              onOpen={onOpen}
              onForceStop={onForceStop}
            />
          )}
        </header>
      ) : fragment.reserve ? (
        <div className="group-head" aria-hidden="true" />
      ) : null}

      <div
        className="fragment-grid"
        style={{ gridTemplateRows: `repeat(${fragment.rows}, var(--half))` }}
      >
        {fragment.tiles.map((tile) => {
          const style = {
            gridColumn: `${tile.x + 1} / span ${tile.w}`,
            gridRow: `${tile.r + 1} / span ${tile.h}`,
          }
          const entity = entityFor(data, tile)
          if (!entity) return null

          if (tile.kind === 'service') {
            return (
              <ServiceTile
                key={tile.ref}
                tile={tile}
                service={entity}
                now={now}
                busy={busyOps[entity.id] ?? null}
                onOp={onOp}
                onOpen={onOpen}
                onLog={onLog}
                style={style}
              />
            )
          }

          if (tile.kind === 'launcher') {
            return (
              <LauncherTile
                key={tile.ref}
                launcher={entity}
                now={now}
                pending={launchers.pending[entity.id] ?? null}
                onRun={launchers.run}
                onAsk={launchers.ask}
                style={style}
              />
            )
          }

          if (tile.kind === 'project') {
            return (
              <ProjectTile
                key={tile.ref}
                project={entity}
                pending={projectOpen?.pending === entity.id}
                onOpen={projectOpen?.open}
                style={style}
              />
            )
          }

          return (
            <ActionTile
              key={tile.ref}
              action={entity}
              job={runs.get(entity.id) ?? null}
              now={now}
              onOpen={onOpenAction}
              style={style}
            />
          )
        })}
      </div>

    </section>
  )
}
