import test from 'node:test'
import assert from 'node:assert/strict'
import { THEMES, isTheme, resolveTheme, themeIcon, themeLabel } from './theme.js'

test('the choice is system, light, dark or the sun, in that order', () => {
  assert.deepEqual([...THEMES], ['system', 'light', 'dark', 'sun'])
  assert.equal(isTheme('system'), true)
  assert.equal(isTheme('light'), true)
  assert.equal(isTheme('dark'), true)
  assert.equal(isTheme('sun'), true)
  assert.equal(isTheme('sepia'), false)
  assert.equal(isTheme(undefined), false)
})

test('system follows the OS, a chosen theme ignores it', () => {
  assert.equal(resolveTheme('system', true), 'dark')
  assert.equal(resolveTheme('system', false), 'light')
  assert.equal(resolveTheme('light', true), 'light')
  assert.equal(resolveTheme('dark', false), 'dark')
})

test('an unknown choice resolves like system instead of breaking the page', () => {
  assert.equal(resolveTheme('sepia', true), 'dark')
  assert.equal(resolveTheme(null, false), 'light')
})

test('sunrise / sunset follows the sky, not the OS', () => {
  const timeZone = 'Europe/Berlin'
  const day = new Date('2026-06-21T12:00:00Z')
  const night = new Date('2026-06-21T23:00:00Z')

  // The OS says dark and the sun says day: the sun wins.
  assert.equal(resolveTheme('sun', true, { now: day, timeZone }), 'light')
  assert.equal(resolveTheme('sun', false, { now: night, timeZone }), 'dark')
})

test('sunrise / sunset without a known zone is still a day and a night', () => {
  assert.equal(
    resolveTheme('sun', true, { now: new Date('2026-06-21T12:00:00Z'), timeZone: 'UTC' }),
    'light',
  )
  assert.equal(
    resolveTheme('sun', false, { now: new Date('2026-06-21T23:00:00Z'), timeZone: 'UTC' }),
    'dark',
  )
})

test('each choice has a label and its own glyph', () => {
  assert.deepEqual(
    THEMES.map((choice) => themeLabel(choice)),
    ['System', 'Light', 'Dark', 'Sunrise / sunset'],
  )
  assert.deepEqual(
    THEMES.map((choice) => themeIcon(choice)),
    ['monitor', 'sun', 'moon', 'sunrise'],
  )
  assert.equal(themeLabel('nope'), 'System')
  assert.equal(themeIcon('nope'), 'monitor')
})
