// What the "save this tab" bar asks Chrome for, and the URLs it refuses. The
// fake chrome here has only the one method the module uses.

import test from 'node:test'
import assert from 'node:assert/strict'
import { activeTab, savableUrl } from './active-tab.js'

test('asks for the active tab of the last focused window', async () => {
  const calls = []
  const chrome = {
    tabs: {
      async query(query) {
        calls.push(query)
        return [{ id: 7, url: 'https://example.com/a', title: 'Example' }]
      },
    },
  }

  assert.deepEqual(await activeTab(chrome), {
    url: 'https://example.com/a',
    title: 'Example',
    icon: '',
    id: 7,
  })
  assert.deepEqual(calls, [{ active: true, lastFocusedWindow: true }])
})

test('a missing title comes back empty so the caller can fall back to the URL', async () => {
  const chrome = { tabs: { query: async () => [{ url: 'https://example.com/b' }] } }
  assert.deepEqual(await activeTab(chrome), { url: 'https://example.com/b', title: '', icon: '', id: null })
})

test('the favicon Chrome reports travels with the tab', async () => {
  const chrome = {
    tabs: {
      query: async () => [
        { url: 'https://example.com/c', title: 'C', favIconUrl: 'https://example.com/favicon.ico' },
      ],
    },
  }
  assert.equal((await activeTab(chrome)).icon, 'https://example.com/favicon.ico')
})

test('no tabs API is a page without a tab, not an error', async () => {
  assert.equal(await activeTab({}), null)
  assert.equal(await activeTab(undefined), null)
})

test('a tab without a URL is nothing to offer', async () => {
  assert.equal(await activeTab({ tabs: { query: async () => [{ id: 2 }] } }), null)
  assert.equal(await activeTab({ tabs: { query: async () => [] } }), null)
})

test('a query Chrome refuses reads as no tab', async () => {
  const chrome = {
    tabs: {
      query: async () => {
        throw new Error('no access')
      },
    },
  }
  assert.equal(await activeTab(chrome), null)
})

test('only http(s) pages can be saved', () => {
  assert.equal(savableUrl('https://example.com/a'), true)
  assert.equal(savableUrl('http://example.com/a'), true)
  assert.equal(savableUrl('chrome://newtab'), false)
  assert.equal(savableUrl('chrome-extension://abc/board.html'), false)
  assert.equal(savableUrl('file:///Users/me/notes.md'), false)
  assert.equal(savableUrl(undefined), false)
})
