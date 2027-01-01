// Chrome's address bar: `fj <anything>` resolves with the same rules as the
// jump bar. The omnibox has no mode chip, so a bare number follows the mode
// the bar last saved; `#103` and `repo#103` stay explicit.
//
// Suggestions must be answered synchronously, so the config is cached here and
// refreshed when the prefs record changes (Settings writes it).

import {
  normalizeJumpConfig,
  normalizeJumpMode,
  normalizeRecentRepo,
  resolveJump,
} from '../ui/board/jump.js'
import { PREFS_KEY } from './prefs.js'
import { openLink } from './open-link.js'

const escape = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

export function jumpStateFrom(all = {}) {
  const config = normalizeJumpConfig(all.jumpConfig)
  return {
    config,
    mode: normalizeJumpMode(all.jumpMode, config),
    lastRepo: normalizeRecentRepo(all.jumpLastRepo, config),
  }
}

// A suggestion's content is a shorthand that resolves back to that exact
// candidate, so picking the second row with the mouse and pressing Enter pick
// the same door.
export function jumpContent(candidate) {
  switch (candidate.kind) {
    case 'jira':
      return candidate.label
    case 'pr':
      return `${candidate.org}/${candidate.repo}#${candidate.number}`
    case 'pulls':
      return `${candidate.org}/${candidate.repo}#`
    case 'repo':
      return `${candidate.org}/${candidate.repo}`
    default:
      return candidate.url
  }
}

export function omniboxSuggestions(text, state) {
  const resolved = resolveJump(text, state)
  return resolved.candidates.map((candidate) => ({
    content: jumpContent(candidate),
    description: `${escape(candidate.label)} <dim>${escape(candidate.detail)}</dim>`,
  }))
}

export function registerOmnibox(omnibox, { storage, tabs } = {}) {
  if (!omnibox?.onInputChanged?.addListener) return null

  let state = jumpStateFrom({})

  const refresh = async () => {
    try {
      const record = storage?.local ? await storage.local.get(PREFS_KEY) : {}
      state = jumpStateFrom(record?.[PREFS_KEY] ?? {})
    } catch {
      // Keep the last good state: the address bar still works with defaults.
    }
    return state
  }

  void refresh()

  const onChanged = (changes, area) => {
    if (area !== 'local' || !changes?.[PREFS_KEY]) return
    state = jumpStateFrom(changes[PREFS_KEY].newValue ?? {})
  }
  storage?.onChanged?.addListener?.(onChanged)

  omnibox.onInputChanged.addListener((text, suggest) => {
    suggest(omniboxSuggestions(text, state))
  })

  omnibox.onInputEntered.addListener((text) => {
    const target = resolveJump(text, state).candidates[0]
    if (target) void openLink(tabs, target.url)
  })

  return {
    refresh,
    dispose() {
      storage?.onChanged?.removeListener?.(onChanged)
    },
  }
}
