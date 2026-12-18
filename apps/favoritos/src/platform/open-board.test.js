// The front door: one board window, focused rather than duplicated.

import test from 'node:test'
import assert from 'node:assert/strict'
import { BOARD_SIZE, openBoard } from './open-board.js'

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

function fakeWindows() {
  const calls = []
  return {
    calls,
    async create(props) {
      calls.push({ kind: 'create', props })
      return { id: 9, ...props, tabs: [{ id: 10, url: props.url }] }
    },
    async update(id, props) {
      calls.push({ kind: 'update', id, props })
      return { id, ...props }
    },
  }
}

const BOARD = 'chrome-extension://abc/board.html'

test('no board open creates an 800×600 popup window', async () => {
  const tabs = fakeTabs([{ id: 1, url: 'https://example.com' }])
  const windows = fakeWindows()
  const result = await openBoard(tabs, BOARD, windows)

  assert.equal(result.created, true)
  assert.deepEqual(windows.calls, [
    {
      kind: 'create',
      props: { url: BOARD, type: 'popup', width: 800, height: 600, focused: true },
    },
  ])
  assert.equal(result.tab.url, BOARD)
  assert.equal(tabs.calls.filter((call) => call.kind === 'create').length, 0)
})

test('the size is a parameter, not a constant baked into the call', async () => {
  const tabs = fakeTabs()
  const windows = fakeWindows()
  await openBoard(tabs, BOARD, windows, { width: 1024, height: 720 })
  assert.equal(windows.calls[0].props.width, 1024)
  assert.equal(windows.calls[0].props.height, 720)
  assert.deepEqual([BOARD_SIZE.width, BOARD_SIZE.height], [800, 600])
})

test('an open board is focused, not duplicated', async () => {
  const tabs = fakeTabs([
    { id: 1, url: 'https://example.com' },
    { id: 7, url: BOARD, windowId: 3 },
  ])
  const windows = fakeWindows()

  const result = await openBoard(tabs, BOARD, windows)

  assert.equal(result.created, false)
  assert.equal(result.tab.id, 7)
  assert.deepEqual(tabs.calls.at(-1), { kind: 'update', id: 7, props: { active: true } })
  assert.equal(tabs.calls.filter((call) => call.kind === 'create').length, 0)
  assert.deepEqual(windows.calls, [{ kind: 'update', id: 3, props: { focused: true } }])
})

test('a window that cannot be focused does not break the open', async () => {
  const tabs = fakeTabs([{ id: 7, url: BOARD, windowId: 3 }])
  const result = await openBoard(tabs, BOARD, null)
  assert.equal(result.created, false)
})

test('without a windows API the board still opens, as a tab', async () => {
  const tabs = fakeTabs([{ id: 1, url: 'https://example.com' }])
  const result = await openBoard(tabs, BOARD, null)

  assert.equal(result.created, true)
  assert.deepEqual(tabs.calls.at(-1), { kind: 'create', props: { url: BOARD, active: true } })
})

test('another extension page is not the board', async () => {
  const tabs = fakeTabs([{ id: 7, url: 'chrome-extension://abc/popup.html' }])
  const result = await openBoard(tabs, BOARD, fakeWindows())
  assert.equal(result.created, true)
})
