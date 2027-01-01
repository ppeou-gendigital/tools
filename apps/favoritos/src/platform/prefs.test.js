// Preferences are named keys with defaults over a storage area, nothing more.

import test from 'node:test'
import assert from 'node:assert/strict'
import { createPrefs } from './prefs.js'

function fakeStorage(initial = {}) {
  const data = { ...initial }
  return {
    data,
    async get(key) {
      if (key == null) return { ...data }
      return Object.prototype.hasOwnProperty.call(data, key) ? { [key]: data[key] } : {}
    },
    async set(patch) {
      Object.assign(data, patch)
    },
  }
}

test('an unset preference reads its default', async () => {
  const prefs = createPrefs({ storage: fakeStorage() })
  assert.equal(await prefs.get('theme'), 'system')
  assert.equal(await prefs.get('missing'), null)
})

test('a stored preference wins and survives a new prefs instance', async () => {
  const storage = fakeStorage()
  await createPrefs({ storage }).set('theme', 'light')
  assert.equal(await createPrefs({ storage }).get('theme'), 'light')
  assert.deepEqual(storage.data, { theme: 'light' })
})

test('a stored null is a value, not a missing key', async () => {
  const storage = fakeStorage({ theme: null })
  assert.equal(await createPrefs({ storage }).get('theme'), null)
})

test('a broken storage area surfaces the error', async () => {
  const broken = {
    async get() {
      throw new Error('no storage')
    },
    async set() {
      throw new Error('no storage')
    },
  }
  const prefs = createPrefs({ storage: broken })
  await assert.rejects(() => prefs.get('theme'), /no storage/)
})
