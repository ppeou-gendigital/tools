import test from 'node:test'
import assert from 'node:assert/strict'
import { clampLeft, readPanLeft, writePanLeft } from './panMemory.js'

function store(initial = {}) {
  const data = new Map(Object.entries(initial))
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, value),
    read: (key) => data.get(key),
  }
}

test('a saved offset is clamped into the board', () => {
  assert.equal(clampLeft(120, 806), 120)
  assert.equal(clampLeft(1200, 806), 806)
  assert.equal(clampLeft(-40, 806), 0)
  assert.equal(clampLeft(120, -1), 0)
  assert.equal(clampLeft(Number.NaN, 806), 0)
})

test('a stored offset reads back', () => {
  assert.equal(readPanLeft(store({ 'ops.pan': '430' }), 'ops.pan'), 430)
  assert.equal(readPanLeft(store({ 'ops.pan': '430.6' }), 'ops.pan'), 430.6)
})

test('a missing or unreadable offset is no position', () => {
  assert.equal(readPanLeft(store(), 'ops.pan'), null)
  assert.equal(readPanLeft(store({ 'ops.pan': 'left' }), 'ops.pan'), null)
  assert.equal(readPanLeft(store({ 'ops.pan': '-12' }), 'ops.pan'), null)
  assert.equal(readPanLeft(null, 'ops.pan'), null)
  assert.equal(readPanLeft(store({ 'ops.pan': '12' }), ''), null)
})

test('an offset is stored as whole pixels', () => {
  const storage = store()
  writePanLeft(storage, 'ops.pan', 430.6)
  assert.equal(storage.read('ops.pan'), '431')
  writePanLeft(storage, 'ops.pan', -3)
  assert.equal(storage.read('ops.pan'), '0')
})

test('a store that refuses to write does not throw', () => {
  const storage = {
    setItem() {
      throw new Error('quota')
    },
  }
  assert.doesNotThrow(() => writePanLeft(storage, 'ops.pan', 12))
  assert.doesNotThrow(() => writePanLeft(null, 'ops.pan', 12))
})
