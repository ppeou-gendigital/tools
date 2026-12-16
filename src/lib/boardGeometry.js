// The board unmounts while another view is open, so the geometry it last
// measured has to outlive it: the Settings readout reports the numbers this
// window really used instead of guessing a second time.
let last = null

export function publishGeometry(geom, visible) {
  if (!geom) return
  last = { ...geom, visible }
}

export function readGeometry() {
  return last
}
