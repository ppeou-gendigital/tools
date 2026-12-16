export const STATE_META = {
  up: { label: 'up', color: 'green' },
  down: { label: 'down', color: 'gray' },
  starting: { label: 'starting', color: 'yellow' },
  stopping: { label: 'stopping', color: 'orange' },
  stuck: { label: 'stuck', color: 'red' },
}

export function stateMeta(state) {
  return STATE_META[state] ?? { label: state ?? 'unknown', color: 'gray' }
}

export const JOB_META = {
  running: { label: 'running', color: 'blue' },
  succeeded: { label: 'succeeded', color: 'green' },
  failed: { label: 'failed', color: 'red' },
  cancelled: { label: 'cancelled', color: 'gray' },
}

export function jobMeta(status) {
  return JOB_META[status] ?? { label: status ?? 'unknown', color: 'gray' }
}

export function formatDuration(ms) {
  if (ms == null || !Number.isFinite(ms) || ms < 0) return '—'
  const seconds = Math.round(ms / 1000)
  if (seconds < 60) return `${seconds}s`
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes}m ${String(seconds % 60).padStart(2, '0')}s`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ${String(minutes % 60).padStart(2, '0')}m`
  const days = Math.floor(hours / 24)
  return `${days}d ${hours % 24}h`
}

export function formatClock(timestamp) {
  if (!timestamp) return '—'
  return new Date(timestamp).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
}

export function formatAgo(timestamp, now = Date.now()) {
  if (!timestamp) return ''
  const delta = Math.max(0, now - timestamp)
  if (delta < 10_000) return 'just now'
  return `${formatDuration(delta)} ago`
}

export function maskToken(token) {
  if (!token) return ''
  return `${token.slice(0, 4)}…${token.slice(-4)}`
}

// One dot for the whole toolbar: worst state wins, partial health is blue so it
// does not read as "everything is fine".
export function overallColor(services) {
  if (!services?.length) return 'gray'
  if (services.some((service) => service.state === 'stuck')) return 'red'
  if (services.some((service) => service.state === 'starting' || service.state === 'stopping')) {
    return 'yellow'
  }
  if (services.every((service) => service.state === 'up')) return 'green'
  if (services.some((service) => service.state === 'up')) return 'blue'
  return 'gray'
}
