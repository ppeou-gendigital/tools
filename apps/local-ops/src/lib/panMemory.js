// Where the board was left. The popup's document is thrown away every time it
// closes, so the only way back to the lane the reader was on is a number in
// storage. It is stored as the raw scroll offset: the popup always opens at the
// same width, so pixels are the position that was on screen. Clamping keeps an
// offset saved on a longer board (a different AEM page, a wider window) from
// landing past the end, and re-applying it after the lanes arrive is what makes
// the position survive a first paint that had no AEM lane yet.

export function clampLeft(left, max) {
  if (!Number.isFinite(left) || left <= 0) return 0
  const limit = Number.isFinite(max) && max > 0 ? max : 0
  return Math.min(left, limit)
}

export function readPanLeft(storage, key) {
  if (!storage || !key) return null
  try {
    const raw = storage.getItem(key)
    if (raw == null) return null
    const value = Number.parseFloat(raw)
    return Number.isFinite(value) && value >= 0 ? value : null
  } catch {
    return null
  }
}

export function writePanLeft(storage, key, left) {
  if (!storage || !key) return
  const value = Number(left)
  const offset = Number.isFinite(value) ? Math.round(Math.max(0, value)) : 0
  try {
    storage.setItem(key, String(offset))
  } catch {
    // A full or disabled store is not worth breaking the pan over.
  }
}
