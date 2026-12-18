// Badge feedback: what the toolbar shows after a save, and that a stale timer is
// replaced instead of clearing a newer badge.

import test from 'node:test'
import assert from 'node:assert/strict'
import { createBadgeFeedback } from './feedback.js'

function fakeAction({ fail = false } = {}) {
  const calls = []
  const run = (kind, arg) => {
    calls.push([kind, arg])
    return fail ? Promise.reject(new Error('no action')) : Promise.resolve()
  }
  return {
    calls,
    action: {
      setBadgeText: (arg) => run('text', arg.text),
      setBadgeBackgroundColor: (arg) => run('color', arg.color),
    },
  }
}

function fakeTimers() {
  const pending = new Map()
  const cleared = []
  let next = 0
  return {
    pending,
    cleared,
    setTimeout(fn, ms) {
      next += 1
      pending.set(next, { fn, ms })
      return next
    },
    clearTimeout(id) {
      cleared.push(id)
      pending.delete(id)
    },
    runAll() {
      for (const [id, timer] of [...pending]) {
        pending.delete(id)
        timer.fn()
      }
    },
  }
}

test('a save shows a green check and clears it after the delay', async () => {
  const { action, calls } = fakeAction()
  const timers = fakeTimers()
  const feedback = createBadgeFeedback({ action, delay: 1500, timers })

  await feedback.saved({ created: true })

  assert.deepEqual(calls[0], ['color', '#2e7d32'])
  assert.deepEqual(calls[1], ['text', '✓'])
  assert.equal(timers.pending.size, 1)
  const [timer] = [...timers.pending.values()]
  assert.equal(timer.ms, 1500)

  timers.runAll()
  await Promise.resolve()
  assert.deepEqual(calls[2], ['text', ''])
  assert.equal(timers.pending.size, 0)
})

test('a failure shows a red mark instead', async () => {
  const { action, calls } = fakeAction()
  const feedback = createBadgeFeedback({ action, timers: fakeTimers() })

  await feedback.failed(new Error('nope'))

  assert.deepEqual(calls[0], ['color', '#c62828'])
  assert.deepEqual(calls[1], ['text', '!'])
})

test('a second result clears the first timer, so the badge does not clear early', async () => {
  const { action } = fakeAction()
  const timers = fakeTimers()
  const feedback = createBadgeFeedback({ action, timers })

  await feedback.saved()
  await feedback.failed()
  assert.equal(timers.cleared.length, 1)
  assert.equal(timers.pending.size, 1)
})

test('a rejected badge call never fails the save path', async () => {
  const { action } = fakeAction({ fail: true })
  const feedback = createBadgeFeedback({ action, timers: fakeTimers() })
  await feedback.saved()
  await feedback.clear()
})

test('clear removes the badge and its timer', async () => {
  const { action, calls } = fakeAction()
  const timers = fakeTimers()
  const feedback = createBadgeFeedback({ action, timers })

  await feedback.saved()
  await feedback.clear()

  assert.equal(timers.cleared.length, 1)
  assert.deepEqual(calls.at(-1), ['text', ''])
})
