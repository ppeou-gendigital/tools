import test from 'node:test'
import assert from 'node:assert/strict'
import { nextSunTransition, sunTimes, themeForSun } from './sun.js'

const minutes = (date) => date.getUTCHours() * 60 + date.getUTCMinutes()

function near(actual, expected, tolerance = 8) {
  return Math.abs(minutes(actual) - expected) <= tolerance
}

test('San Francisco midsummer sunrise and sunset land where NOAA says', () => {
  const times = sunTimes({ date: new Date('2024-06-20T18:00:00Z'), lat: 37.7749, lon: -122.4194 })
  assert.equal(times.polar, null)
  // 05:48 PDT and 20:35 PDT, in UTC.
  assert.ok(near(times.sunrise, 12 * 60 + 48), `sunrise ${times.sunrise.toISOString()}`)
  assert.ok(near(times.sunset, 3 * 60 + 35), `sunset ${times.sunset.toISOString()}`)
  assert.ok(times.sunrise < times.sunset)
})

test('the southern hemisphere has short winter days', () => {
  const times = sunTimes({ date: new Date('2024-06-20T02:00:00Z'), lat: -33.8688, lon: 151.2093 })
  assert.equal(times.polar, null)
  const daylightHours = (times.sunset - times.sunrise) / 3_600_000
  assert.ok(daylightHours > 9 && daylightHours < 11, `daylight ${daylightHours}`)
})

test('polar day and polar night are reported instead of NaN', () => {
  const summer = sunTimes({ date: new Date('2024-06-21T12:00:00Z'), lat: 69.6492, lon: 18.9553 })
  assert.equal(summer.polar, 'day')
  assert.equal(summer.sunrise, null)
  assert.equal(themeForSun({ now: new Date('2024-06-21T12:00:00Z'), lat: 69.6492, lon: 18.9553 }), 'light')

  const winter = sunTimes({ date: new Date('2024-12-21T12:00:00Z'), lat: 69.6492, lon: 18.9553 })
  assert.equal(winter.polar, 'night')
  assert.equal(themeForSun({ now: new Date('2024-12-21T12:00:00Z'), lat: 69.6492, lon: 18.9553 }), 'dark')
})

test('the theme follows the daylight window and the edges are inclusive', () => {
  const lat = 37.7749
  const lon = -122.4194
  const times = sunTimes({ date: new Date('2024-06-20T18:00:00Z'), lat, lon })
  assert.equal(themeForSun({ now: times.sunrise, lat, lon }), 'light')
  assert.equal(themeForSun({ now: new Date(times.sunrise.getTime() - 60_000), lat, lon }), 'dark')
  assert.equal(themeForSun({ now: new Date(times.sunset.getTime() - 60_000), lat, lon }), 'light')
  assert.equal(themeForSun({ now: times.sunset, lat, lon }), 'dark')
})

test('the next transition is in the future and within two days', () => {
  const lat = 37.7749
  const lon = -122.4194
  const now = new Date('2024-06-20T18:00:00Z')
  const next = nextSunTransition({ now, lat, lon })
  assert.ok(next instanceof Date)
  assert.ok(next.getTime() > now.getTime())
  assert.ok(next.getTime() - now.getTime() < 2 * 24 * 3_600_000)

  // After sunset, the next flip is tomorrow's sunrise.
  const sunset = sunTimes({ now, lat, lon }).sunset
  const afterSunset = nextSunTransition({ now: new Date(sunset.getTime() + 60_000), lat, lon })
  assert.ok(afterSunset.getTime() > sunset.getTime())
  assert.equal(nextSunTransition({ now, lat: 90, lon: 0 }), null)
})

test('missing or out-of-range coordinates produce no times', () => {
  assert.deepEqual(sunTimes({ date: new Date(), lat: NaN, lon: 0 }), {
    sunrise: null,
    sunset: null,
    polar: null,
  })
  assert.deepEqual(sunTimes({ date: new Date(), lat: 120, lon: 0 }), {
    sunrise: null,
    sunset: null,
    polar: null,
  })
})
