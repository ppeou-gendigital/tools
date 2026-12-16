import { formatDuration } from './format.js'

// Metro-style tile model: one state, one fill, and which verbs the state allows.
// The rules live here (not in the component) so they can be tested without a DOM.
const BASE = {
  up: { tone: 'up', canStart: false, canStop: true, canRestart: true },
  starting: { tone: 'starting', canStart: false, canStop: true, canRestart: false },
  down: { tone: 'down', canStart: true, canStop: false, canRestart: true },
  stopping: { tone: 'stopping', canStart: false, canStop: false, canRestart: false },
  stuck: { tone: 'stuck', canStart: false, canStop: true, canRestart: true },
}

export function tileModel(service) {
  const base = BASE[service?.state] ?? BASE.down
  const cwdOk = service?.cwdOk !== false
  return {
    tone: base.tone,
    canStart: base.canStart && cwdOk,
    canStop: base.canStop,
    canRestart: base.canRestart && cwdOk,
  }
}

// Compact elapsed clock for in-flight transitions: 0:12, 1:04:33.
export function formatElapsed(ms) {
  const total = Math.max(0, Math.floor((Number(ms) || 0) / 1000))
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const seconds = total % 60
  const tail = `${minutes}:${String(seconds).padStart(2, '0')}`
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}` : tail
}

// The status row splits the sentence in two: a state word and the figure that
// supports it. The tile prints the word at 2×2 and up; the 1×1 shows only the
// light, because a name, a verb and a full sentence do not share 80px.
export function tileStatus(service, now = Date.now()) {
  const since = service?.since ?? now
  const elapsed = now - since
  switch (service?.state) {
    case 'up':
      return { label: 'up', detail: formatDuration(elapsed) }
    case 'starting':
      return { label: 'starting', detail: formatElapsed(elapsed) }
    case 'stopping':
      return { label: 'stopping', detail: formatElapsed(elapsed) }
    case 'stuck':
      return { label: 'no answer', detail: formatElapsed(elapsed) }
    default:
      return { label: 'down', detail: null }
  }
}

// A tile with no brand mark borrows its first word: "AEM Author" -> "Ae".
// Title case, so it reads as a mark rather than an acronym.
export function monogram(label) {
  const word = String(label ?? '').trim().split(/\s+/)[0] ?? ''
  const letters = word.replace(/[^\p{L}\p{N}]/gu, '')
  if (!letters) return '?'
  return letters.charAt(0).toUpperCase() + letters.slice(1, 2).toLowerCase()
}

export function stopLabel(confirming) {
  return confirming ? 'SURE?' : 'STOP'
}
