// The front door: one board tab, focused rather than duplicated.

import test from 'node:test'
import assert from 'node:assert/strict'
import { openBoard } from './open-board.js'

function fakeTabs(tabs = []) {
  const calls = []
  let nextId = 100
  return {
    calls,
    tabs,
    async query(queryInfo) {
      calls.push({ kind: 'query', queryInfo })
      return tabs
    },
    async update(id, props) {
      calls.push({ kind: 'update', id, props })
      return { id, ...props }
    },
    async create(props) {
      calls.push({ kind: 'create', props })
      return { id: (nextId += 1), ...props }
    },
  }
}

const BOARD = 'chrome-extension://abc/board.html'

test('no board open creates one and focuses it', async () => {
  const tabs = fakeTabs([{ id: 1, url: 'https://example.com' }])
  const result = await openBoard(tabs, BOARD)

  assert.equal(result.created, true)
  assert.deepEqual(tabs.calls.at(-1), { kind: 'create', props: { url: BOARD, active: true } })
})

test('an open board is focused, not duplicated', async () => {
  const tabs = fakeTabs([
    { id: 1, url: 'https://example.com' },
    { id: 7, url: BOARD, windowId: 3 },
  ])
  const windows = {
    calls: [],
    async update(id, props) {
      this.calls.push({ id, props })
      return { id, ...props }
    },
  }

  const result = await openBoard(tabs, BOARD, windows)

  assert.equal(result.created, false)
  assert.equal(result.tab.id, 7)
  assert.deepEqual(tabs.calls.at(-1), { kind: 'update', id: 7, props: { active: true } })
  assert.equal(tabs.calls.filter((call) => call.kind === 'create').length, 0)
  assert.deepEqual(windows.calls, [{ id: 3, props: { focused: true } }])
})

test('a window that cannot be focused does not break the open', async () => {
  const tabs = fakeTabs([{ id: 7, url: BOARD, windowId: 3 }])
  const result = await openBoard(tabs, BOARD, null)
  assert.equal(result.created, false)
})

test('another extension page is not the board', async () => {
  const tabs = fakeTabs([{ id: 7, url: 'chrome-extension://abc/popup.html' }])
  const result = await openBoard(tabs, BOARD)
  assert.equal(result.created, true)
})
