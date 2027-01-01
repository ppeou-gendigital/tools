// Sunrise and sunset for a latitude/longitude, NOAA solar equations. No
// network, no timezone database: the result is a pair of UTC instants, and the
// caller decides what "now" is.

const RAD = Math.PI / 180
const DAY_MS = 24 * 60 * 60 * 1000

function dayOfYear(date) {
  const start = Date.UTC(date.getUTCFullYear(), 0, 0)
  return Math.floor((date.getTime() - start) / DAY_MS)
}

export function sunTimes({ date = new Date(), lat, lon } = {}) {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    return { sunrise: null, sunset: null, polar: null }
  }
  if (lat > 90 || lat < -90 || lon > 180 || lon < -180) {
    return { sunrise: null, sunset: null, polar: null }
  }

  const at = new Date(date)
  // Solar position at the middle of the UTC day is accurate to a minute or two.
  const gamma = ((2 * Math.PI) / 365) * (dayOfYear(at) - 1)
  const eqTime =
    229.18 *
    (0.000075 +
      0.001868 * Math.cos(gamma) -
      0.032077 * Math.sin(gamma) -
      0.014615 * Math.cos(2 * gamma) -
      0.040849 * Math.sin(2 * gamma))
  const decl =
    0.006918 -
    0.399912 * Math.cos(gamma) +
    0.070257 * Math.sin(gamma) -
    0.006758 * Math.cos(2 * gamma) +
    0.000907 * Math.sin(2 * gamma) -
    0.002697 * Math.cos(3 * gamma) +
    0.00148 * Math.sin(3 * gamma)

  const latRad = lat * RAD
  const cosHourAngle =
    Math.cos(90.833 * RAD) / (Math.cos(latRad) * Math.cos(decl)) -
    Math.tan(latRad) * Math.tan(decl)

  // The sun never crosses the horizon at this latitude and date.
  if (cosHourAngle > 1) return { sunrise: null, sunset: null, polar: 'night' }
  if (cosHourAngle < -1) return { sunrise: null, sunset: null, polar: 'day' }

  const hourAngle = Math.acos(cosHourAngle) / RAD
  const base = Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate())
  const sunriseMinutes = 720 - 4 * (lon + hourAngle) - eqTime
  const sunsetMinutes = 720 - 4 * (lon - hourAngle) - eqTime

  return {
    sunrise: new Date(base + sunriseMinutes * 60_000),
    sunset: new Date(base + sunsetMinutes * 60_000),
    polar: null,
  }
}

export function themeForSun({ now = new Date(), lat, lon, fallback = 'dark' } = {}) {
  const at = new Date(now)
  // A sunset west of Greenwich can fall after midnight UTC, so the UTC day of
  // `now` is not necessarily the solar day the sun is setting on. Check the
  // neighbouring days as well and let the daylight interval decide.
  for (const offset of [-1, 0, 1]) {
    const times = sunTimes({ date: new Date(at.getTime() + offset * DAY_MS), lat, lon })
    if (times.polar === 'day') return 'light'
    if (times.polar === 'night' && offset === 0) return 'dark'
    if (!times.sunrise || !times.sunset) continue
    if (at.getTime() >= times.sunrise.getTime() && at.getTime() < times.sunset.getTime()) {
      return 'light'
    }
  }
  return 'dark'
}

// The instant the theme would flip, so the UI can wake up at the boundary
// instead of polling.
export function nextSunTransition({ now = new Date(), lat, lon } = {}) {
  const at = new Date(now)
  const candidates = []
  for (const offset of [-1, 0, 1]) {
    const times = sunTimes({ date: new Date(at.getTime() + offset * DAY_MS), lat, lon })
    for (const entry of [times.sunrise, times.sunset]) {
      if (entry && entry.getTime() > at.getTime()) candidates.push(entry.getTime())
    }
  }
  const next = candidates.sort((left, right) => left - right)[0]
  return next ? new Date(next) : null
}
