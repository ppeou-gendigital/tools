const UNITS = ['B', 'KB', 'MB', 'GB', 'TB', 'PB']

// Decimal units (Finder's convention) with a fixed-width feel: one decimal
// below a hundred of a unit, so the three memory figures still add up on screen
// (24.5 used + 44.2 available = 68.7 total) instead of rounding to 24 + 44 = 68.
export function formatBytes(value) {
  if (value == null || !Number.isFinite(value) || value < 0) return '—'
  if (value < 1000) return `${Math.round(value)} B`
  let size = value
  let unit = 0
  while (size >= 1000 && unit < UNITS.length - 1) {
    size /= 1000
    unit += 1
  }
  if (size < 99.95) return `${size.toFixed(1)} ${UNITS[unit]}`
  return `${Math.round(size)} ${UNITS[unit]}`
}

export function formatRate(bytesPerSecond) {
  if (bytesPerSecond == null || !Number.isFinite(bytesPerSecond) || bytesPerSecond < 0) return '—'
  return `${formatBytes(bytesPerSecond)}/s`
}

export function formatPercent(value, digits = 0) {
  if (value == null || !Number.isFinite(value)) return '—'
  return `${value.toFixed(digits)}%`
}

export function formatLoad(load = []) {
  return load.map((value) => (Number.isFinite(value) ? value.toFixed(2) : '—')).join(' · ')
}

export function formatUptime(seconds) {
  if (seconds == null || !Number.isFinite(seconds)) return '—'
  const total = Math.floor(seconds)
  const days = Math.floor(total / 86400)
  const hours = Math.floor((total % 86400) / 3600)
  if (days) return `${days}d ${hours}h`
  const minutes = Math.floor((total % 3600) / 60)
  if (hours) return `${hours}h ${minutes}m`
  return `${minutes}m`
}

export function portUrl(port) {
  return `http://localhost:${port}`
}

export function portKey(entry) {
  return `${entry?.pid ?? '?'}-${entry?.port ?? '?'}`
}

export function filterPorts(ports, { mode = 'dev', query = '' } = {}) {
  const needle = String(query ?? '').trim().toLowerCase()
  return (ports ?? []).filter((entry) => {
    if (mode !== 'all' && !entry.dev) return false
    if (!needle) return true
    return [entry.port, entry.process, entry.project, entry.bind, entry.dir, entry.command].some(
      (field) => String(field ?? '').toLowerCase().includes(needle),
    )
  })
}
