// The omnibox half: `fj` asks the same resolver the bar does, caches the prefs
// so suggestions can answer synchronously, and opens the top reading.

import test from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULT_JUMP_CONFIG, resolveJump } from '../ui/board/jump.js'
import { PREFS_KEY } from './prefs.js'
import {
  jumpContent,
  jumpStateFrom,
  omniboxSuggestions,
  registerOmnibox,
} from './omnibox.js'

function fakeOmnibox() {
  const listeners = { changed: null, entered: null }
  return {
    listeners,
    onInputChanged: {
      addListener(fn) {
        listeners.changed = fn
      },
    },
    onInputEntered: {
      addListener(fn) {
        listeners.entered = fn
      },
    },
  }
}

function fakeStorage(record = {}) {
  return {
    local: {
      async get(key) {
        return { [key]: record }
      },
    },
    onChanged: {
      addListener() {},
      removeListener() {},
    },
  }
}

const suggestionsFor = (text, state = jumpStateFrom({})) => {
  const omnibox = fakeOmnibox()
  const api = registerOmnibox(omnibox, {
    storage: fakeStorage(),
    tabs: { async create() {} },
  })
  let out = []
  omnibox.listeners.changed(text, (value) => {
    out = value
  })
  return { api, out }
}

test('a suggestion content resolves back to the same target', () => {
  for (const text of ['117636', '#103', 'norton-da#103', 'norton-da', 'WEBEXP-9']) {
    const state = jumpStateFrom({})
    const result = resolveJump(text, state)
    for (const candidate of result.candidates) {
      const again = resolveJump(jumpContent(candidate), state).candidates[0]
      assert.equal(again.url, candidate.url, `${text} → ${jumpContent(candidate)}`)
    }
  }
})

test('the omnibox follows the saved mode, like the chip', () => {
  const state = jumpStateFrom({ jumpMode: 'repo:norton-da' })
  const suggestions = omniboxSuggestions('117636', state)
  assert.equal(suggestions[0].content, 'gendigital-webexp/norton-da#117636')
  assert.match(suggestions[0].description, /norton-da#117636/)
  assert.match(suggestions[0].description, /<dim>/)

  // The bar is Jira by default, so the same number reads the other way.
  assert.equal(omniboxSuggestions('117636', jumpStateFrom({}))[0].content, 'WEBEXP-117636')
})

test('descriptions escape the text Chrome renders as XML', () => {
  const state = jumpStateFrom({})
  const [url] = omniboxSuggestions('https://example.com/a?b=1&c=<2>', state)
  assert.match(url.description, /&amp;/)
  assert.match(url.description, /&lt;2&gt;/)
  assert.doesNotMatch(url.description, /<2>/)
})

test('registerOmnibox reads the prefs and opens the top reading', async () => {
  const omnibox = fakeOmnibox()
  const tabs = { calls: [], async create(props) { this.calls.push(props) } }
  const storage = fakeStorage({ jumpMode: 'repo:norton-da', jumpConfig: undefined })

  const api = registerOmnibox(omnibox, { storage, tabs })
  await api.refresh()

  let suggestions = []
  omnibox.listeners.changed('103', (value) => {
    suggestions = value
  })
  assert.equal(suggestions[0].content, 'gendigital-webexp/norton-da#103')

  omnibox.listeners.entered('gendigital-webexp/norton-da#103')
  await Promise.resolve()
  await Promise.resolve()
  assert.deepEqual(tabs.calls, [
    {
      url: 'https://github.com/gendigital-webexp/norton-da/pull/103',
      active: true,
    },
  ])
})

test('a missing config falls back to the shipped defaults', () => {
  assert.deepEqual(jumpStateFrom({}).config, {
    jira: { ...DEFAULT_JUMP_CONFIG.jira },
    github: { org: DEFAULT_JUMP_CONFIG.github.org, repos: [...DEFAULT_JUMP_CONFIG.github.repos] },
  })
})

test('nothing is suggested for text the resolver does not understand', () => {
  const { out } = suggestionsFor('nortn')
  assert.deepEqual(out, [])
})

test('the second reading is reachable through its content', () => {
  const { out } = suggestionsFor('103')
  assert.equal(out[0].content, 'WEBEXP-103')
  assert.equal(out[1].content, 'gendigital-webexp/norton-ew#103')
})
