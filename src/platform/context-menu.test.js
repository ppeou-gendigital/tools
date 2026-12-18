// The right-click handler, driven the way Chrome drives it: a fake menu click
// into the real API on a memory store. Registration is checked separately with a
// fake chrome.contextMenus.

import test from 'node:test'
import assert from 'node:assert/strict'
import { createTestApi } from '../api/fixtures/api.js'
import { CODES } from '../shared/errors.js'
import { MENU, registerMenus, createMenuHandler } from './context-menu.js'

function feedbackSpy() {
  const seen = []
  return {
    seen,
    saved: async (result) => seen.push({ kind: 'saved', result }),
    failed: async (error) => seen.push({ kind: 'failed', error }),
  }
}

async function setup() {
  const env = createTestApi()
  const feedback = feedbackSpy()
  const onMenuClick = createMenuHandler({ api: env.api, feedback })
  return { ...env, feedback, onMenuClick }
}

test('the menu registers a parent with a page item and a link item', () => {
  const calls = []
  const menus = {
    removeAll(callback) {
      calls.push({ removeAll: true })
      callback()
    },
    create(options) {
      calls.push(options)
    },
  }

  registerMenus(menus)

  assert.deepEqual(calls[0], { removeAll: true })
  assert.deepEqual(calls[1], { id: MENU.parent, title: 'Favoritos', contexts: ['page', 'link'] })
  assert.deepEqual(calls[2], {
    id: MENU.page,
    parentId: MENU.parent,
    title: 'Add page to Favoritos',
    contexts: ['page'],
  })
  assert.deepEqual(calls[3], {
    id: MENU.link,
    parentId: MENU.parent,
    title: 'Add link to Favoritos',
    contexts: ['link'],
  })
})

test('right-clicking a page saves its canonical URL and title, untagged', async () => {
  const { api, onMenuClick, feedback } = await setup()

  const result = await onMenuClick(
    { menuItemId: MENU.page, pageUrl: 'https://Example.com:443/a/?utm_source=newsletter' },
    { title: 'A useful page' },
  )

  assert.equal(result.created, true)
  assert.equal(result.bookmark.url, 'https://example.com/a')
  assert.equal(result.bookmark.title, 'A useful page')
  assert.deepEqual(result.bookmark.tag_keys, [])
  assert.equal(feedback.seen.length, 1)
  assert.equal(feedback.seen[0].kind, 'saved')
  assert.deepEqual((await api.bookmarks.list()).map((row) => row.id), [result.bookmark.id])
})

test('clicking the same page again saves nothing and keeps the revision', async () => {
  const { api, onMenuClick } = await setup()
  await onMenuClick({ menuItemId: MENU.page, pageUrl: 'https://example.com/a' }, { title: 'A' })
  const revision = await api.document.revision()

  const again = await onMenuClick({ menuItemId: MENU.page, pageUrl: 'https://EXAMPLE.com/a/' }, { title: 'A again' })

  assert.equal(again.created, false)
  assert.equal(again.bookmark.id, (await api.bookmarks.list())[0].id)
  assert.equal(again.bookmark.title, 'A')
  assert.equal(await api.document.revision(), revision)
})

test('right-clicking a link saves the link URL with the selected text', async () => {
  const { api, onMenuClick } = await setup()

  const result = await onMenuClick(
    { menuItemId: MENU.link, pageUrl: 'https://example.com/host', linkUrl: 'https://llm.example/guide' },
    { title: 'Host page' },
  )

  assert.equal(result.created, true)
  assert.equal(result.bookmark.url, 'https://llm.example/guide')
  assert.equal(result.bookmark.title, '')
  assert.equal((await api.bookmarks.count()), 1)
})

test('a page without a pageUrl uses the tab URL', async () => {
  const { onMenuClick } = await setup()
  const result = await onMenuClick({ menuItemId: MENU.page }, { url: 'https://example.com/tab', title: 'Tab' })
  assert.equal(result.bookmark.url, 'https://example.com/tab')
  assert.equal(result.bookmark.title, 'Tab')
})

test('an unsupported URL shows the failure badge and writes nothing', async () => {
  const { api, onMenuClick, feedback } = await setup()

  const result = await onMenuClick(
    { menuItemId: MENU.page, pageUrl: 'chrome://extensions' },
    { title: 'Extensions' },
  )

  assert.equal(result.error.code, CODES.INVALID_URL)
  assert.equal(feedback.seen.length, 1)
  assert.equal(feedback.seen[0].kind, 'failed')
  assert.equal(feedback.seen[0].error.code, CODES.INVALID_URL)
  assert.equal(await api.bookmarks.count(), 0)
  assert.equal(await api.document.revision(), 0)
})

test('a click on the parent item is ignored', async () => {
  const { api, onMenuClick, feedback } = await setup()
  const result = await onMenuClick({ menuItemId: MENU.parent }, { title: 'A' })
  assert.deepEqual(result, { ignored: true })
  assert.deepEqual(feedback.seen, [])
  assert.equal(await api.bookmarks.count(), 0)
})
