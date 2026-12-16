import test from 'node:test'
import assert from 'node:assert/strict'
import { launcherModel } from './launchers.js'

const launcher = (extra = {}) => ({
  id: 'opera',
  label: 'Opera',
  state: 'down',
  flagged: false,
  flag: '--disable-web-security',
  since: null,
  busy: null,
  ...extra,
})

const NOW = 10_000_000

test('a stopped browser offers Launch only', () => {
  const model = launcherModel(launcher(), NOW)
  assert.equal(model.tone, 'gray')
  assert.equal(model.status, 'not running')
  assert.deepEqual(model.primary, { op: 'launch', label: 'Launch' })
  assert.equal(model.secondary, null)
})

test('running with the flag offers Open and Quit', () => {
  const model = launcherModel(launcher({ state: 'up', flagged: true, since: NOW - 3_600_000 }), NOW)
  assert.equal(model.tone, 'green')
  assert.equal(model.status, 'running 1h 00m')
  assert.deepEqual(model.primary, { op: 'launch', label: 'Open' })
  assert.deepEqual(model.secondary, { op: 'quit', label: 'Quit' })
})

test('running without the flag demands a relaunch', () => {
  const model = launcherModel(launcher({ state: 'up', flagged: false }), NOW)
  assert.equal(model.tone, 'yellow')
  assert.equal(model.status, 'running without flags')
  assert.equal(model.primary.op, 'relaunch')
  assert.match(model.note, /--disable-web-security/)
})

test('busy states disable every verb', () => {
  for (const busy of ['launching', 'relaunching', 'quitting']) {
    const model = launcherModel(launcher({ busy }), NOW)
    assert.equal(model.tone, 'orange')
    assert.equal(model.primary, null)
    assert.equal(model.secondary, null)
  }
})

test('an unknown launcher shape reads as stopped', () => {
  const model = launcherModel(null, NOW)
  assert.equal(model.tone, 'gray')
  assert.equal(model.status, 'not running')
})

test('every state carries a status word and its figure for larger faces', () => {
  assert.deepEqual(launcherModel(launcher(), NOW).state, { label: 'off', detail: null })
  assert.deepEqual(
    launcherModel(launcher({ state: 'up', flagged: true, since: NOW - 3_600_000 }), NOW).state,
    { label: 'running', detail: '1h 00m' },
  )
  assert.deepEqual(launcherModel(launcher({ state: 'up', flagged: false }), NOW).state, {
    label: 'no flags',
    detail: null,
  })
  assert.deepEqual(launcherModel(launcher({ busy: 'relaunching' }), NOW).state, {
    label: 'relaunching…',
    detail: null,
  })
})
