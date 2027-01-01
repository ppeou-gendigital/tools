// A saved link opens in a tab; off the extension it falls back to a window.

import test from 'node:test'
import assert from 'node:assert/strict'
import { openLink } from './open-link.js'

test('a saved link opens in a new tab', async () => {
  const calls = []
  const tabs = {
    async create(props) {
      calls.push(props)
      return { id: 1, ...props }
    },
  }

  const result = await openLink(tabs, 'https://example.com/a')
  assert.equal(result.opened, 'tab')
  assert.deepEqual(calls, [{ url: 'https://example.com/a', active: true }])
})

test('without chrome the dev server opens a window instead', async () => {
  const calls = []
  const result = await openLink(null, 'https://example.com/b', (...args) => calls.push(args))
  assert.equal(result.opened, 'window')
  assert.deepEqual(calls, [['https://example.com/b', '_blank', 'noopener']])
})
