import test from 'node:test'
import assert from 'node:assert/strict'
import { hasLocation, nextTheme, resolveTheme } from './theme.js'
import { sunTimes } from './sun.js'

const SAN_FRANCISCO = { lat: 37.7749, lon: -122.4194 }

test('explicit themes win over everything else', () => {
  assert.equal(resolveTheme({ pref: 'light', systemDark: true }), 'light')
  assert.equal(resolveTheme({ pref: 'dark', systemDark: false }), 'dark')
  assert.equal(resolveTheme({ pref: 'system', systemDark: true }), 'dark')
  assert.equal(resolveTheme({ pref: 'system', systemDark: false }), 'light')
})

test('sunrise needs a location and otherwise falls back to the system', () => {
  assert.equal(
    resolveTheme({ pref: 'sunrise', systemDark: true, location: null }),
    'dark',
  )
  assert.equal(
    resolveTheme({ pref: 'sunrise', systemDark: false, location: { lat: 'x' } }),
    'light',
  )
})

test('sunrise resolves by the sun at that location', () => {
  const times = sunTimes({ date: new Date('2024-06-20T18:00:00Z'), ...SAN_FRANCISCO })
  assert.equal(
    resolveTheme({
      pref: 'sunrise',
      systemDark: true,
      now: new Date(times.sunrise.getTime() + 3_600_000),
      location: SAN_FRANCISCO,
    }),
    'light',
  )
  assert.equal(
    resolveTheme({
      pref: 'sunrise',
      systemDark: false,
      now: new Date(times.sunset.getTime() + 3_600_000),
      location: SAN_FRANCISCO,
    }),
    'dark',
  )
})

test('hasLocation rejects incomplete and impossible coordinates', () => {
  assert.equal(hasLocation(SAN_FRANCISCO), true)
  assert.equal(hasLocation(null), false)
  assert.equal(hasLocation({ lat: 10 }), false)
  assert.equal(hasLocation({ lat: 200, lon: 0 }), false)
  assert.equal(hasLocation({ lat: 0, lon: 181 }), false)
})

test('the theme cycle visits all four preferences', () => {
  assert.equal(nextTheme('system'), 'light')
  assert.equal(nextTheme('light'), 'dark')
  assert.equal(nextTheme('dark'), 'sunrise')
  assert.equal(nextTheme('sunrise'), 'system')
  assert.equal(nextTheme('unknown'), 'system')
})
