// Where the pan bar's thumb sits inside its track. The thumb is as wide as the
// visible share of the board and travels only the distance left over, so at the
// end its right edge meets the track's right edge. Scaling both by scrollWidth
// alone makes the thumb drift behind the content and stop short of the end.
export const MIN_THUMB = 28

export function panThumb({ scrollLeft, scrollWidth, clientWidth, track, min = MIN_THUMB }) {
  const max = scrollWidth - clientWidth
  if (max <= 1 || track <= 0) return null

  const width = Math.min(track, Math.max(min, (clientWidth / scrollWidth) * track))
  const at = Math.min(Math.max(scrollLeft, 0), max)
  return { width, left: (at / max) * (track - width) }
}
