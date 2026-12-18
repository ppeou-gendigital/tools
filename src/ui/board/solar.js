// When the sun is up, without a network and without asking for a location.
// The browser will tell us its timezone, and the timezone's reference city is
// close enough for a theme that changes twice a day: the sun moves four minutes
// per degree of longitude, so even a city on the far side of a wide zone is
// under an hour away.
//
// The arithmetic is the sunrise equation (mean anomaly, equation of the centre,
// ecliptic longitude, declination, hour angle) and is pure: tests fix a date and
// a place and compare against the almanac.

const RAD = Math.PI / 180
const MS_PER_DAY = 86_400_000
const JULIAN_UNIX_EPOCH = 2_440_587.5
const JULIAN_2000 = 2_451_545
const OBLIQUITY = 23.4397 * RAD
// −0.833°: half the solar disc plus refraction, the definition of sunrise.
const HORIZON = -0.833 * RAD

// The reference city of each zone, to two decimals. A zone not listed falls
// back to the equator at the zone's meridian, which is 06:00 and 18:00 local
// solar time all year — a plain day window, not a wrong season.
const ZONE_POINTS = {
  UTC: [51.48, 0],
  'Europe/London': [51.51, -0.13],
  'Europe/Dublin': [53.35, -6.26],
  'Europe/Lisbon': [38.72, -9.14],
  'Europe/Madrid': [40.42, -3.7],
  'Europe/Paris': [48.86, 2.35],
  'Europe/Brussels': [50.85, 4.35],
  'Europe/Amsterdam': [52.37, 4.9],
  'Europe/Berlin': [52.52, 13.41],
  'Europe/Zurich': [47.38, 8.54],
  'Europe/Vienna': [48.21, 16.37],
  'Europe/Rome': [41.9, 12.5],
  'Europe/Copenhagen': [55.68, 12.57],
  'Europe/Stockholm': [59.33, 18.07],
  'Europe/Oslo': [59.91, 10.75],
  'Europe/Helsinki': [60.17, 24.94],
  'Europe/Warsaw': [52.23, 21.01],
  'Europe/Prague': [50.08, 14.44],
  'Europe/Budapest': [47.5, 19.04],
  'Europe/Athens': [37.98, 23.73],
  'Europe/Bucharest': [44.43, 26.1],
  'Europe/Kyiv': [50.45, 30.52],
  'Europe/Istanbul': [41.01, 28.98],
  'Europe/Moscow': [55.76, 37.62],
  'Atlantic/Reykjavik': [64.15, -21.94],
  'America/New_York': [40.71, -74.01],
  'America/Toronto': [43.65, -79.38],
  'America/Chicago': [41.88, -87.63],
  'America/Denver': [39.74, -104.99],
  'America/Phoenix': [33.45, -112.07],
  'America/Los_Angeles': [34.05, -118.24],
  'America/Vancouver': [49.28, -123.12],
  'America/Anchorage': [61.22, -149.9],
  'America/Mexico_City': [19.43, -99.13],
  'America/Bogota': [4.71, -74.07],
  'America/Lima': [-12.05, -77.04],
  'America/Santiago': [-33.45, -70.67],
  'America/Sao_Paulo': [-23.55, -46.63],
  'America/Argentina/Buenos_Aires': [-34.6, -58.38],
  'Africa/Casablanca': [33.57, -7.59],
  'Africa/Cairo': [30.04, 31.24],
  'Africa/Lagos': [6.52, 3.38],
  'Africa/Nairobi': [-1.29, 36.82],
  'Africa/Johannesburg': [-26.2, 28.05],
  'Asia/Dubai': [25.2, 55.27],
  'Asia/Karachi': [24.86, 67.01],
  'Asia/Kolkata': [22.57, 88.36],
  'Asia/Dhaka': [23.81, 90.41],
  'Asia/Bangkok': [13.76, 100.5],
  'Asia/Jakarta': [-6.21, 106.85],
  'Asia/Singapore': [1.35, 103.82],
  'Asia/Hong_Kong': [22.32, 114.17],
  'Asia/Shanghai': [31.23, 121.47],
  'Asia/Taipei': [25.03, 121.57],
  'Asia/Seoul': [37.57, 126.98],
  'Asia/Tokyo': [35.68, 139.69],
  'Australia/Perth': [-31.95, 115.86],
  'Australia/Brisbane': [-27.47, 153.03],
  'Australia/Sydney': [-33.87, 151.21],
  'Australia/Melbourne': [-37.81, 144.96],
  'Pacific/Auckland': [-36.85, 174.76],
}

// A zone name is free-form user data as far as we know; Intl throws on a bad
// one, and a theme is not worth a broken page.
function safeZone(timeZone) {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone }).format(0)
    return timeZone
  } catch {
    return 'UTC'
  }
}

// The offset in milliseconds the zone applies at that instant, DST included.
export function zoneOffsetMs(timeZone, ms) {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      timeZoneName: 'longOffset',
    }).formatToParts(new Date(ms))
    const name = parts.find((part) => part.type === 'timeZoneName')?.value ?? 'GMT'
    const match = name.match(/GMT([+-])(\d{2}):?(\d{2})?/)
    if (!match) return 0
    const sign = match[1] === '-' ? -1 : 1
    return sign * (Number(match[2]) * 60 + Number(match[3] ?? 0)) * 60_000
  } catch {
    return 0
  }
}

// Where on Earth the zone's clock is anchored: its reference city, or the
// equator at the zone's meridian when the zone is not one we know. Longitude is
// folded into ±180: +14:00 is 210° east, the same meridian as −150°.
const foldLongitude = (degrees) => ((((degrees + 180) % 360) + 360) % 360) - 180

export function zonePoint(timeZone) {
  const known = ZONE_POINTS[timeZone]
  if (known) return { latitude: known[0], longitude: known[1] }
  if (!timeZone) return null
  return {
    latitude: 0,
    longitude: foldLongitude((zoneOffsetMs(timeZone, Date.now()) / 3_600_000) * 15),
  }
}

function localDate(timeZone, ms) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(ms))
  const get = (type) => Number(parts.find((part) => part.type === type)?.value)
  return { year: get('year'), month: get('month'), day: get('day') }
}

const toJulian = (ms) => ms / MS_PER_DAY + JULIAN_UNIX_EPOCH

// The two moments the sun crosses the horizon on the zone's local day. `polar`
// is set when the sun does not cross at all: 'day' or 'night' for the whole
// day, which is what happens above the circles in summer and winter.
export function sunTimes({ now = new Date(), timeZone, latitude, longitude }) {
  const ms = now instanceof Date ? now.getTime() : Number(now)
  const zone = safeZone(timeZone)
  const { year, month, day } = localDate(zone, ms)
  const noon = Date.UTC(year, month - 1, day, 12)
  const localNoon = noon - zoneOffsetMs(zone, noon)

  // Whole days since J2000 noon, taken to the nearest one: the transit this
  // formula returns is the solar noon of the *local* date, and either floor or
  // ceil alone pulls one side of the date line onto the neighbouring day.
  const n = Math.round(toJulian(localNoon) - JULIAN_2000)
  // East-positive longitude: solar noon comes earlier east of Greenwich, so the
  // mean solar time loses the longitude's share of a day.
  const meanSolarTime = n - longitude / 360

  const meanAnomaly = (357.5291 + 0.98560028 * meanSolarTime) % 360
  const center =
    1.9148 * Math.sin(meanAnomaly * RAD) +
    0.02 * Math.sin(2 * meanAnomaly * RAD) +
    0.0003 * Math.sin(3 * meanAnomaly * RAD)
  const ecliptic = (meanAnomaly + center + 180 + 102.9372) % 360

  const transit =
    JULIAN_2000 +
    meanSolarTime +
    0.0053 * Math.sin(meanAnomaly * RAD) -
    0.0069 * Math.sin(2 * ecliptic * RAD)

  const declination = Math.asin(Math.sin(ecliptic * RAD) * Math.sin(OBLIQUITY))
  const phi = latitude * RAD
  const cosHourAngle =
    (Math.sin(HORIZON) - Math.sin(phi) * Math.sin(declination)) /
    (Math.cos(phi) * Math.cos(declination))

  if (cosHourAngle > 1) return { sunrise: null, sunset: null, polar: 'night' }
  if (cosHourAngle < -1) return { sunrise: null, sunset: null, polar: 'day' }

  const hourAngle = Math.acos(cosHourAngle) / RAD
  const toMs = (julian) => (julian - JULIAN_UNIX_EPOCH) * MS_PER_DAY

  return {
    sunrise: toMs(transit - hourAngle / 360),
    sunset: toMs(transit + hourAngle / 360),
    polar: null,
  }
}

// Is the sun up at `now` where the zone's clock lives? No location is asked
// for; see zonePoint for what "where" means.
export function isDaylight({ now = new Date(), timeZone }) {
  const point = zonePoint(timeZone)
  if (!point) return true

  const times = sunTimes({ now, timeZone, ...point })
  if (times.polar) return times.polar === 'day'

  const ms = now instanceof Date ? now.getTime() : Number(now)
  return ms >= times.sunrise && ms < times.sunset
}
