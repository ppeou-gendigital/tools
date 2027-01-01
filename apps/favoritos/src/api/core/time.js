// Time is always an ISO-8601 UTC string with millisecond precision. Nothing in
// this tree calls Date.now(): the caller injects a clock function.

const TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/

export function isTimestamp(value) {
  return typeof value === 'string' && TIMESTAMP.test(value)
}

export function toIso(date) {
  return date.toISOString()
}

export function nowIso(clock) {
  const value = typeof clock === 'function' ? clock() : clock
  return toIso(value instanceof Date ? value : new Date(value))
}

export function maxTs(a, b) {
  if (!a) return b ?? null
  if (!b) return a
  return a >= b ? a : b
}

export function addDays(iso, days) {
  const date = new Date(iso)
  date.setUTCDate(date.getUTCDate() + days)
  return toIso(date)
}

export function daysBetween(fromIso, toIsoValue) {
  return Math.floor((Date.parse(toIsoValue) - Date.parse(fromIso)) / 86400000)
}
