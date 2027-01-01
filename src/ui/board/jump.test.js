// The bar's resolver: every way a number, a repo and a URL can be written,
// and which reading Enter takes. Pure, so the tests are the contract.

import test from 'node:test'
import assert from 'node:assert/strict'
import {
  DEFAULT_JUMP_CONFIG,
  JIRA_MODE,
  MAX_RECENT,
  modeForRepo,
  normalizeJumpConfig,
  normalizeJumpMode,
  normalizeRecentRepo,
  rememberJump,
  resolveJump,
  sanitizeRecent,
} from './jump.js'

const resolve = (text, options = {}) =>
  resolveJump(text, { config: DEFAULT_JUMP_CONFIG, mode: JIRA_MODE, ...options })

const kinds = (result) => result.candidates.map((candidate) => candidate.kind)
const labels = (result) => result.candidates.map((candidate) => candidate.label)

test('a bare number is a ticket when the bar points at Jira', () => {
  const result = resolve('117636')
  assert.deepEqual(kinds(result), ['jira', 'pr'])
  assert.equal(result.candidates[0].label, 'WEBEXP-117636')
  assert.equal(
    result.candidates[0].url,
    'https://gendigital.atlassian.net/browse/WEBEXP-117636',
  )
  // The other reading is never hidden, it is just second.
  assert.equal(result.candidates[1].label, 'norton-ew#117636')
  assert.equal(result.candidates[1].url, 'https://github.com/gendigital-webexp/norton-ew/pull/117636')
})

test('a bare number is a pull request when a repo is chosen', () => {
  const result = resolve('103', { mode: modeForRepo('norton-da') })
  assert.deepEqual(kinds(result), ['pr', 'jira'])
  assert.equal(result.candidates[0].label, 'norton-da#103')
  assert.equal(result.candidates[0].url, 'https://github.com/gendigital-webexp/norton-da/pull/103')
  assert.equal(result.candidates[1].label, 'WEBEXP-103')
})

test('the last repo feeds the second reading in Jira mode', () => {
  const result = resolve('103', { lastRepo: 'norton-da' })
  assert.deepEqual(kinds(result), ['jira', 'pr'])
  assert.equal(result.candidates[1].label, 'norton-da#103')
})

test('leading zeros and surrounding brackets survive', () => {
  const result = resolve('  <0103>  ')
  assert.deepEqual(kinds(result), ['jira', 'pr'])
  assert.equal(result.candidates[0].label, 'WEBEXP-0103')
  assert.equal(result.candidates[1].label, 'norton-ew#0103')
})

test('#103 always means a pull request, whichever mode is on', () => {
  const result = resolve('#103')
  assert.deepEqual(kinds(result), ['pr'])
  assert.equal(result.candidates[0].label, 'norton-ew#103')
})

test('# alone means the repo pull-request list', () => {
  const result = resolve('#', { mode: modeForRepo('norton-da') })
  assert.deepEqual(kinds(result), ['pulls'])
  assert.equal(result.candidates[0].url, 'https://github.com/gendigital-webexp/norton-da/pulls')
})

test('a repo name with # makes that repo pull request', () => {
  const result = resolve('norton-da#103')
  assert.deepEqual(kinds(result), ['pr'])
  assert.equal(result.candidates[0].label, 'norton-da#103')

  const spaced = resolve('norton-da #103')
  assert.equal(spaced.candidates[0].url, 'https://github.com/gendigital-webexp/norton-da/pull/103')
})

test('a repo name with a space or a slash makes a pull request too', () => {
  assert.equal(
    resolve('norton-da 103').candidates[0].url,
    'https://github.com/gendigital-webexp/norton-da/pull/103',
  )
  assert.equal(
    resolve('norton-da/103').candidates[0].url,
    'https://github.com/gendigital-webexp/norton-da/pull/103',
  )
  assert.equal(
    resolve('other-org/norton-da/103').candidates[0].url,
    'https://github.com/other-org/norton-da/pull/103',
  )
})

test('another org can be typed through', () => {
  const result = resolve('other-org/norton-ew#7')
  assert.equal(result.candidates[0].url, 'https://github.com/other-org/norton-ew/pull/7')
  assert.equal(result.candidates[0].detail, 'Pull request · other-org/norton-ew')
})

test('an issue key opens its own project, uppercased', () => {
  const result = resolve('abc-123')
  assert.deepEqual(kinds(result), ['jira'])
  assert.equal(result.candidates[0].label, 'ABC-123')
  assert.equal(result.candidates[0].url, 'https://gendigital.atlassian.net/browse/ABC-123')
})

test('a configured repo that looks like an issue key is still a repo', () => {
  const config = {
    ...DEFAULT_JUMP_CONFIG,
    github: { org: 'gendigital-webexp', repos: ['release-2024'] },
  }
  const result = resolve('release-2024', { config })
  assert.deepEqual(kinds(result), ['repo'])
  assert.equal(result.candidates[0].url, 'https://github.com/gendigital-webexp/release-2024')
})

test('a repo name lists matching repos, exact first', () => {
  const result = resolve('norton')
  assert.deepEqual(kinds(result), ['repo', 'repo'])
  assert.deepEqual(labels(result), ['norton-ew', 'norton-da'])

  const exact = resolve('norton-da')
  assert.deepEqual(labels(exact), ['norton-da'])
  assert.deepEqual(
    exact.candidates[0].actions.map((action) => action.key),
    ['open', 'pulls'],
  )
})

test('org/repo names the repo in that org', () => {
  const result = resolve('gendigital-webexp/norton-da')
  assert.deepEqual(kinds(result), ['repo'])
  assert.equal(result.candidates[0].url, 'https://github.com/gendigital-webexp/norton-da')
})

test('a pasted URL opens exactly as pasted', () => {
  const url = 'https://github.com/gendigital-webexp/norton-ew/pull/103/files'
  const result = resolve(url)
  assert.deepEqual(kinds(result), ['url'])
  assert.equal(result.candidates[0].url, url)
})

test('unknown text explains itself instead of guessing', () => {
  const result = resolve('nortn')
  assert.deepEqual(result.candidates, [])
  assert.match(result.hint, /No match/)
})

test('with no repos configured, numbers stay Jira and # says why it cannot', () => {
  const config = { ...DEFAULT_JUMP_CONFIG, github: { org: 'gendigital-webexp', repos: [] } }
  const number = resolve('103', { config })
  assert.deepEqual(kinds(number), ['jira'])

  const pr = resolve('#103', { config })
  assert.deepEqual(pr.candidates, [])
  assert.match(pr.hint, /repo in Settings/)
})

test('config normalizes hosts, keys and duplicate repos', () => {
  const config = normalizeJumpConfig({
    jira: { base: 'jira.example.com/', project: 'webexp' },
    github: {
      org: 'gendigital-webexp',
      repos: ['norton-ew', 'NORTON-EW', 'norton-da.git', 'https://github.com/gendigital-webexp/other', 'bad repo'],
    },
  })

  assert.equal(config.jira.base, 'https://jira.example.com')
  assert.equal(config.jira.project, 'WEBEXP')
  assert.deepEqual(config.github.repos, ['norton-ew', 'norton-da', 'other'])
})

test('a context path on the Jira base is kept', () => {
  const config = { jira: { base: 'https://jira.example.com/jira', project: 'WEBEXP' } }
  const result = resolve('12', { config })
  assert.equal(result.candidates[0].url, 'https://jira.example.com/jira/browse/WEBEXP-12')
})

test('an empty repo list is respected, a missing one falls back', () => {
  assert.deepEqual(normalizeJumpConfig({ github: { repos: [] } }).github.repos, [])
  assert.deepEqual(normalizeJumpConfig({}).github.repos, [...DEFAULT_JUMP_CONFIG.github.repos])
  assert.deepEqual(normalizeJumpConfig({ github: { repos: 'nope' } }).github.repos, [
    ...DEFAULT_JUMP_CONFIG.github.repos,
  ])
})

test('mode falls back to Jira when its repo is gone, case-insensitively found otherwise', () => {
  assert.equal(normalizeJumpMode('repo:norton-da'), 'repo:norton-da')
  assert.equal(normalizeJumpMode('repo:NORTON-EW'), modeForRepo('norton-ew'))
  assert.equal(normalizeJumpMode('repo:deleted-repo'), JIRA_MODE)
  assert.equal(normalizeJumpMode('jira'), JIRA_MODE)
  assert.equal(normalizeRecentRepo('norton-da'), 'norton-da')
  assert.equal(normalizeRecentRepo('gone'), null)
})

test('recent targets keep one per URL and cap at five', () => {
  let recent = []
  for (let index = 0; index < 7; index += 1) {
    recent = rememberJump(recent, {
      kind: 'jira',
      label: `WEBEXP-${index}`,
      detail: 'Jira',
      url: `https://jira.example/browse/WEBEXP-${index}`,
    })
  }
  assert.equal(recent.length, MAX_RECENT)
  assert.equal(recent[0].label, 'WEBEXP-6')

  const moved = recent[2]
  recent = rememberJump(recent, moved)
  assert.equal(recent.length, MAX_RECENT)
  assert.equal(recent[0].url, moved.url)
  assert.equal(recent.filter((row) => row.url === moved.url).length, 1)
})

test('stored recents drop junk and duplicates', () => {
  const recent = sanitizeRecent([
    { kind: 'jira', label: 'A', url: 'https://a.example/1' },
    { kind: 'jira', label: 'A again', url: 'https://a.example/1' },
    { kind: 'nope', label: 'B', url: 'https://b.example/2' },
    { kind: 'pr', label: 'C', url: 'not-a-url' },
    null,
  ])
  assert.deepEqual(labels({ candidates: recent }), ['A'])
})
