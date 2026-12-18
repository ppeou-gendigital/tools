import test from 'node:test'
import assert from 'node:assert/strict'
import { isDaylight, sunTimes, zoneOffsetMs, zonePoint } from './solar.js'

const minutes = (ms, iso) => Math.abs(ms - Date.parse(iso)) / 60_000

test('a zone we know uses its reference city', () => {
  assert.deepEqual(zonePoint('Europe/Berlin'), { latitude: 52.52, longitude: 13.41 })
  assert.deepEqual(zonePoint('America/New_York'), { latitude: 40.71, longitude: -74.01 })
})

test('a zone we do not know falls back to the equator at its meridian', () => {
  // +14:00, no daylight saving: 210° east folds to −150°.
  assert.deepEqual(zonePoint('Pacific/Kiritimati'), { latitude: 0, longitude: -150 })
  assert.equal(zonePoint(undefined), null)
  assert.equal(zonePoint(null), null)
})

test('the zone offset includes daylight saving', () => {
  assert.equal(zoneOffsetMs('Europe/Berlin', Date.parse('2026-01-15T12:00:00Z')), 3_600_000)
  assert.equal(zoneOffsetMs('Europe/Berlin', Date.parse('2026-07-15T12:00:00Z')), 7_200_000)
  assert.equal(zoneOffsetMs('UTC', Date.parse('2026-07-15T12:00:00Z')), 0)
})

test('Berlin midwinter matches the almanac', () => {
  const times = sunTimes({
    now: new Date('2026-12-21T12:00:00Z'),
    timeZone: 'Europe/Berlin',
    latitude: 52.52,
    longitude: 13.41,
  })
  assert.ok(minutes(times.sunrise, '2026-12-21T08:14:00+01:00') < 5, String(new Date(times.sunrise)))
  assert.ok(minutes(times.sunset, '2026-12-21T15:54:00+01:00') < 5, String(new Date(times.sunset)))
  assert.equal(times.polar, null)
})

test('a southern zone keeps its own season', () => {
  const times = sunTimes({
    now: new Date('2026-06-21T02:00:00Z'),
    timeZone: 'Australia/Sydney',
    latitude: -33.87,
    longitude: 151.21,
  })
  // Midwinter in Sydney: a late sunrise and an early sunset.
  assert.ok(minutes(times.sunrise, '2026-06-21T07:00:00+10:00') < 5, String(new Date(times.sunrise)))
  assert.ok(minutes(times.sunset, '2026-06-21T16:54:00+10:00') < 5, String(new Date(times.sunset)))
})

test('a western zone stays on its own day', () => {
  const times = sunTimes({
    now: new Date('2026-06-21T16:00:00Z'),
    timeZone: 'America/New_York',
    latitude: 40.71,
    longitude: -74.01,
  })
  assert.ok(minutes(times.sunrise, '2026-06-21T05:25:00-04:00') < 5, String(new Date(times.sunrise)))
  assert.ok(minutes(times.sunset, '2026-06-21T20:31:00-04:00') < 5, String(new Date(times.sunset)))
})

test('above the circle the sun does not cross at all', () => {
  const june = sunTimes({
    now: new Date('2026-06-21T12:00:00Z'),
    timeZone: 'Europe/Oslo',
    latitude: 78.22,
    longitude: 15.65,
  })
  assert.deepEqual([june.sunrise, june.sunset, june.polar], [null, null, 'day'])

  const december = sunTimes({
    now: new Date('2026-12-21T12:00:00Z'),
    timeZone: 'Europe/Oslo',
    latitude: 78.22,
    longitude: 15.65,
  })
  assert.deepEqual([december.sunrise, december.sunset, december.polar], [null, null, 'night'])
})

test('isDaylight follows those moments on the zone clock', () => {
  const timeZone = 'Europe/Berlin'
  // 21 June: sunrise 04:43, sunset 21:33 local.
  assert.equal(isDaylight({ now: new Date('2026-06-21T02:30:00Z'), timeZone }), false)
  assert.equal(isDaylight({ now: new Date('2026-06-21T03:00:00Z'), timeZone }), true)
  assert.equal(isDaylight({ now: new Date('2026-06-21T12:00:00Z'), timeZone }), true)
  assert.equal(isDaylight({ now: new Date('2026-06-21T21:00:00Z'), timeZone }), false)
})

test('an unknown zone still gets a day and a night', () => {
  const timeZone = 'Pacific/Kiritimati'
  // Noon and 23:00 local, both far from the equator sunrise or sunset.
  assert.equal(isDaylight({ now: new Date('2026-06-21T22:00:00Z'), timeZone }), true)
  assert.equal(isDaylight({ now: new Date('2026-06-22T09:00:00Z'), timeZone }), false)
})
