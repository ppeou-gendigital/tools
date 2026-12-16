import { useEffect, useMemo, useState } from 'react'
import {
  IconChevronRight,
  IconExternalLink,
  IconFileText,
  IconPlayerPlayFilled,
  IconPlayerStopFilled,
  IconRefresh,
} from '@tabler/icons-react'
import { MetroTile } from '../MetroTile.jsx'
import { openExternal } from '../../lib/extension.js'
import { monogram, stopLabel, tileModel, tileStatus } from '../../lib/tiles.js'

const ACTION_ICON = {
  start: <IconPlayerPlayFilled size={15} />,
  stop: <IconPlayerStopFilled size={15} />,
  restart: <IconRefresh size={15} />,
  open: <IconExternalLink size={15} />,
}

function shortLogPath(path) {
  if (!path) return 'error.log'
  return path.split('/').slice(-3).join('/')
}

// One face of a service, as a tile on its own. The layout decides which faces
// appear and in what order; this only knows what each face does.
//
// A verb face is verb-only: the group head already names the service, so the
// face prints its action mark and the action word, nothing else. The status
// face is the service's door, so it carries the identity, the name, the state
// light and the figure that goes with it.
export function ServiceTile({
  tile,
  service,
  now,
  busy,
  onOp,
  onOpen = openExternal,
  onLog,
  style,
}) {
  const model = useMemo(() => tileModel(service), [service])
  const [confirming, setConfirming] = useState(false)
  const pending = Boolean(busy)
  const transitioning = service.state === 'starting' || service.state === 'stopping'
  const locked = pending || transitioning

  // The confirm window belongs to one state: any change resets it, so a stale
  // "SURE?" can never fire at the wrong moment.
  useEffect(() => {
    setConfirming(false)
  }, [service.id, service.state])

  useEffect(() => {
    if (!confirming) return undefined
    const timer = setTimeout(() => setConfirming(false), 2500)
    return () => clearTimeout(timer)
  }, [confirming])

  const status = tileStatus(service, now)

  if (tile.face === 'status') {
    const detail =
      service.pid && status.detail ? `${status.detail} · pid ${service.pid}` : status.detail
    return (
      <MetroTile
        style={style}
        size="medium"
        tone={model.tone}
        icon={monogram(service.label)}
        name={service.label}
        verb="OPEN"
        status={{ label: status.label, detail }}
        onClick={() => onOpen(service.url)}
        ariaLabel={`${service.label}, ${status.label}${detail ? ` ${detail}` : ''}. Open AEM`}
        title={service.url}
      />
    )
  }

  if (tile.face === 'start') {
    return (
      <MetroTile
        style={style}
        op="start"
        icon={ACTION_ICON.start}
        name="Start"
        disabled={!model.canStart || locked}
        busy={busy === 'start'}
        onClick={() => onOp(service.id, 'start')}
        ariaLabel={`Start ${service.label}`}
      />
    )
  }

  if (tile.face === 'stop') {
    function stop() {
      if (!confirming) {
        setConfirming(true)
        return
      }
      setConfirming(false)
      onOp(service.id, 'stop')
    }

    // Stop is allowed while starting (it aborts the boot); every other verb waits.
    return (
      <MetroTile
        style={style}
        op="stop"
        icon={ACTION_ICON.stop}
        name={stopLabel(confirming)}
        confirming={confirming}
        disabled={!model.canStop || pending || service.state === 'stopping'}
        busy={busy === 'stop'}
        onClick={stop}
        ariaLabel={confirming ? `Confirm stop ${service.label}` : `Stop ${service.label}`}
        title={confirming ? 'Tap again to stop' : undefined}
      />
    )
  }

  if (tile.face === 'restart') {
    return (
      <MetroTile
        style={style}
        op="restart"
        icon={ACTION_ICON.restart}
        name="Restart"
        disabled={!model.canRestart || locked}
        busy={busy === 'restart'}
        onClick={() => onOp(service.id, 'restart')}
        ariaLabel={`Restart ${service.label}`}
      />
    )
  }

  if (tile.face === 'open') {
    return (
      <MetroTile
        style={style}
        op="open"
        icon={ACTION_ICON.open}
        name="Open"
        onClick={() => onOpen(service.url)}
        ariaLabel={`Open ${service.label}`}
      />
    )
  }

  const logLine =
    service.lastError || (service.state === 'down' ? 'instance is down' : 'no error reported')

  return (
    <MetroTile
      style={style}
      size="wide"
      tone="plain"
      icon={<IconFileText size={17} />}
      name="Logs"
      verb="OPEN"
      detail="tap to tail"
      content={
        <span className="metro-lines">
          <span>{logLine}</span>
          <span className="metro-lines-sub">{shortLogPath(service.errorLog)}</span>
        </span>
      }
      onClick={() => onLog(service)}
      ariaLabel={`Open ${service.label} error log`}
      title="error.log"
    />
  )
}
