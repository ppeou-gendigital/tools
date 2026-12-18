import test from 'node:test'
import assert from 'node:assert/strict'
import { THEMES, isTheme, resolveTheme, themeIcon, themeLabel } from './theme.js'

test('the choice is system, light or dark, in that order', () => {
  assert.deepEqual([...THEMES], ['system', 'light', 'dark'])
  assert.equal(isTheme('system'), true)
  assert.equal(isTheme('light'), true)
  assert.equal(isTheme('dark'), true)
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

test('each choice has a label and its own glyph', () => {
  assert.deepEqual(
    THEMES.map((choice) => themeLabel(choice)),
    ['System', 'Light', 'Dark'],
  )
  assert.deepEqual(
    THEMES.map((choice) => themeIcon(choice)),
    ['monitor', 'sun', 'moon'],
  )
  assert.equal(themeLabel('nope'), 'System')
  assert.equal(themeIcon('nope'), 'monitor')
})
