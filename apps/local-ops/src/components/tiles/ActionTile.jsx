import { IconPlayerPlay } from '@tabler/icons-react'
import { MetroTile } from '../MetroTile.jsx'
import { formatAgo, formatDuration, jobMeta } from '../../lib/format.js'

// One wide tile per job action. The tile is only a door: the form, live output
// and cancel button live in the drawer it opens. A running action turns the
// tile orange and counts up, so a run started from another window is visible.
export function ActionTile({ action, job, now, onOpen, style }) {
  const running = job?.status === 'running'
  const detail = job
    ? running
      ? `running ${formatDuration(now - job.startedAt)}`
      : `${jobMeta(job.status).label} · ${formatAgo(job.endedAt ?? job.startedAt, now)}`
    : 'never run'

  return (
    <MetroTile
      size="wide"
      tone={running ? 'starting' : 'plain'}
      style={style}
      icon={<IconPlayerPlay size={17} />}
      name={action.label}
      verb="OPEN"
      detail={detail}
      content={
        action.description ? <span className="action-tile-desc">{action.description}</span> : null
      }
      onClick={() => onOpen(action)}
      ariaLabel={`Open ${action.label}, ${detail}`}
      title={`${action.category} · ${detail}`}
    />
  )
}
