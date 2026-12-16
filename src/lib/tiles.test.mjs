import test from 'node:test'
import assert from 'node:assert/strict'
import { formatElapsed, monogram, stopLabel, tileModel, tileStatus } from './tiles.js'

const service = (state, extra = {}) => ({
  id: 'aem-author',
  label: 'AEM Author',
  state,
  cwdOk: true,
  since: 1_000,
  ...extra,
})

test('up allows stop and restart, never start', () => {
  assert.deepEqual(tileModel(service('up')), {
    tone: 'up',
    canStart: false,
    canStop: true,
    canRestart: true,
  })
})

test('starting allows an aborting stop but not restart', () => {
  const model = tileModel(service('starting'))
  assert.equal(model.tone, 'starting')
  assert.equal(model.canStop, true)
  assert.equal(model.canStart, false)
  assert.equal(model.canRestart, false)
})

test('down allows start and restart but not stop', () => {
  const model = tileModel(service('down'))
  assert.equal(model.canStart, true)
  assert.equal(model.canStop, false)
  assert.equal(model.canRestart, true)
})

test('stopping disables every verb', () => {
  const model = tileModel(service('stopping'))
  assert.equal(model.canStart, false)
  assert.equal(model.canStop, false)
  assert.equal(model.canRestart, false)
})

test('stuck offers stop and restart', () => {
  const model = tileModel(service('stuck'))
  assert.equal(model.tone, 'stuck')
  assert.equal(model.canStop, true)
  assert.equal(model.canRestart, true)
})

test('a missing SDK folder blocks start and restart', () => {
  const model = tileModel(service('down', { cwdOk: false }))
  assert.equal(model.canStart, false)
  assert.equal(model.canRestart, false)
  assert.equal(model.canStop, false)
})

test('an unknown state is treated as down', () => {
  const model = tileModel(service('sideways'))
  assert.equal(model.tone, 'down')
  assert.equal(model.canStart, true)
})

test('the status row splits the state word from its figure', () => {
  assert.deepEqual(tileStatus(service('up'), 1_000 + 2 * 86_400_000), {
    label: 'up',
    detail: '2d 0h',
  })
  assert.deepEqual(tileStatus(service('starting'), 1_000 + 12_000), {
    label: 'starting',
    detail: '0:12',
  })
  assert.deepEqual(tileStatus(service('stuck'), 1_000 + 6 * 60_000), {
    label: 'no answer',
    detail: '6:00',
  })
  assert.deepEqual(tileStatus(service('down'), 1_000), { label: 'down', detail: null })
})

test('a tile without a logo borrows its first word', () => {
  assert.equal(monogram('AEM Author'), 'Ae')
  assert.equal(monogram('AEM Publish'), 'Ae')
  assert.equal(monogram('Jobs'), 'Jo')
  assert.equal(monogram('nc-ew-active'), 'Nc')
  assert.equal(monogram(''), '?')
})

test('elapsed clock stays compact', () => {
  assert.equal(formatElapsed(0), '0:00')
  assert.equal(formatElapsed(12_000), '0:12')
  assert.equal(formatElapsed(64_000), '1:04')
  assert.equal(formatElapsed(3_843_000), '1:04:03')
})

test('stop needs a second tap', () => {
  assert.equal(stopLabel(false), 'STOP')
  assert.equal(stopLabel(true), 'SURE?')
})
