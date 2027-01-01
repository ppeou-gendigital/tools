// A jump is a URL plus the words that made it. `117636` is a Jira ticket,
// `#103` a pull request in the repo the bar points at, and `norton-da` the
// repo itself. Pure: no DOM, no chrome, no clock, so the bar, the omnibox and
// the tests all resolve text the same way.
//
// A bare number is genuinely two things at once. The mode chip is the one
// piece of state that decides which one Enter takes; the other stays in the
// list, one ArrowDown away.

export const JIRA_MODE = 'jira'
export const MAX_RECENT = 5

const REPO_NAME = /^[A-Za-z0-9._-]+$/
const PROJECT_KEY = /^[A-Za-z][A-Za-z0-9_]*$/
const RECENT_KINDS = new Set(['jira', 'pr', 'pulls', 'repo', 'url'])
const HASH_REF = /^([A-Za-z0-9._/-]+)\s*#\s*(\d*)$/
const SPACE_REF = /^([A-Za-z0-9._/-]+)\s+(\d+)$/
const SLASH_REF = /^([A-Za-z0-9._/-]+)\/(\d+)$/
const JIRA_KEY = /^([A-Za-z][A-Za-z0-9_]*)-(\d+)$/
const PATH_REF = /^([A-Za-z0-9._-]+)\/([A-Za-z0-9._-]+)$/
const DIGITS = /^\d+$/

export const DEFAULT_JUMP_CONFIG = Object.freeze({
  jira: Object.freeze({ base: 'https://gendigital.atlassian.net', project: 'WEBEXP' }),
  github: Object.freeze({
    org: 'gendigital-webexp',
    repos: Object.freeze(['norton-ew', 'norton-da']),
  }),
})

// A base may be typed as a bare host, and may carry a context path
// (`.../jira`); keep the origin and the path, drop the trailing slash.
function baseUrl(value, fallback) {
  const text = String(value ?? '')
    .trim()
    .replace(/\/+$/, '')
  if (!text) return fallback
  const withScheme = /^https?:\/\//i.test(text) ? text : `https://${text}`
  try {
    const url = new URL(withScheme)
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return fallback
    return `${url.origin}${url.pathname.replace(/\/+$/, '')}`
  } catch {
    return fallback
  }
}

// Settings accepts a repo as a name, `org/repo` or a pasted URL; the record
// only ever holds the last segment.
function repoName(value) {
  const text = String(value ?? '').trim()
  if (!text) return ''
  const path = text.replace(/^https?:\/\/[^/]+\//i, '').replace(/\/+$/, '')
  const last = path.split('/').pop() ?? ''
  return last.replace(/\.git$/i, '')
}

function cleanRepos(value) {
  if (!Array.isArray(value)) return [...DEFAULT_JUMP_CONFIG.github.repos]
  const seen = new Set()
  const repos = []
  for (const item of value) {
    const name = repoName(item)
    if (!REPO_NAME.test(name)) continue
    const key = name.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    repos.push(name)
  }
  return repos
}

// Anything missing or unusable falls back to the shipped default, while an
// explicitly empty repo list stays empty: that is a Jira-only bar.
export function normalizeJumpConfig(input) {
  const raw = input && typeof input === 'object' ? input : {}
  const jira = raw.jira && typeof raw.jira === 'object' ? raw.jira : {}
  const github = raw.github && typeof raw.github === 'object' ? raw.github : {}

  const project = String(jira.project ?? '').trim()
  const org = String(github.org ?? '').trim()

  return {
    jira: {
      base: baseUrl(jira.base, DEFAULT_JUMP_CONFIG.jira.base),
      project: PROJECT_KEY.test(project)
        ? project.toUpperCase()
        : DEFAULT_JUMP_CONFIG.jira.project,
    },
    github: {
      org: REPO_NAME.test(org) ? org : DEFAULT_JUMP_CONFIG.github.org,
      repos: cleanRepos(github.repos),
    },
  }
}

export function repoOfMode(mode) {
  const text = String(mode ?? '')
  return text.startsWith('repo:') ? text.slice(5) : null
}

export function modeForRepo(repo) {
  return `repo:${repo}`
}

export function normalizeJumpMode(mode, config = DEFAULT_JUMP_CONFIG) {
  const wanted = repoOfMode(mode)
  if (!wanted) return JIRA_MODE
  const match = repoMatch(config.github.repos, wanted)
  return match.repo ? modeForRepo(match.repo) : JIRA_MODE
}

export function normalizeRecentRepo(value, config = DEFAULT_JUMP_CONFIG) {
  const match = repoMatch(config.github.repos, value)
  return match.repo
}

function repoMatch(repos, reference) {
  const needle = String(reference ?? '').trim().toLowerCase()
  if (!needle) return { repo: null, matches: [] }

  const exact = repos.find((repo) => repo.toLowerCase() === needle)
  if (exact) return { repo: exact, matches: [exact] }

  const matches = repos.filter((repo) => repo.toLowerCase().startsWith(needle))
  return { repo: matches.length === 1 ? matches[0] : null, matches }
}

function hostOf(base) {
  try {
    return new URL(base).host
  } catch {
    return base
  }
}

// `org/repo`, `repo` or a full URL all reduce to the two parts a GitHub URL
// needs. A repo in the configured org resolves to its authored spelling.
function splitRepoRef(reference, config) {
  const parts = String(reference ?? '')
    .split('/')
    .map((part) => part.trim())
    .filter(Boolean)

  if (parts.length >= 2) {
    return {
      org: parts[parts.length - 2],
      repo: parts[parts.length - 1],
    }
  }

  const only = parts[0] ?? ''
  const match = repoMatch(config.github.repos, only)
  return { org: config.github.org, repo: match.repo ?? only }
}

const repoUrl = (org, repo) => `https://github.com/${org}/${repo}`
const pullsUrl = (org, repo) => `${repoUrl(org, repo)}/pulls`
const prUrl = (org, repo, number) => `${repoUrl(org, repo)}/pull/${number}`

function jiraCandidate(config, project, number) {
  const key = `${project.toUpperCase()}-${number}`
  return {
    kind: 'jira',
    label: key,
    detail: `Jira · ${hostOf(config.jira.base)}`,
    url: `${config.jira.base}/browse/${key}`,
    project: project.toUpperCase(),
    number: String(number),
  }
}

function prCandidate(org, repo, number) {
  return {
    kind: 'pr',
    label: `${repo}#${number}`,
    detail: `Pull request · ${org}/${repo}`,
    url: prUrl(org, repo, number),
    org,
    repo,
    number: String(number),
  }
}

function pullsCandidate(org, repo) {
  return {
    kind: 'pulls',
    label: `${repo} · pull requests`,
    detail: `GitHub · ${org}/${repo}`,
    url: pullsUrl(org, repo),
    org,
    repo,
  }
}

function repoCandidate(org, repo) {
  return {
    kind: 'repo',
    label: repo,
    detail: `GitHub · ${org}/${repo}`,
    url: repoUrl(org, repo),
    org,
    repo,
    // The row offers both doors; Enter takes the repo itself.
    actions: [
      { key: 'open', label: 'Open', url: repoUrl(org, repo) },
      { key: 'pulls', label: 'PRs', url: pullsUrl(org, repo) },
    ],
  }
}

function urlCandidate(url) {
  return { kind: 'url', label: 'Open link', detail: url, url }
}

function stripInput(value) {
  const text = String(value ?? '').trim()
  if (text.startsWith('<') && text.endsWith('>')) return text.slice(1, -1).trim()
  return text
}

function sortRepoMatches(config, query) {
  const needle = query.toLowerCase()
  return config.github.repos
    .map((repo, index) => ({ repo, index, lower: repo.toLowerCase() }))
    .filter((row) => row.lower.includes(needle))
    .sort((a, b) => {
      const rank = (row) => (row.lower === needle ? 0 : row.lower.startsWith(needle) ? 1 : 2)
      return rank(a) - rank(b) || a.index - b.index
    })
    .map((row) => repoCandidate(config.github.org, row.repo))
}

// Resolve one box of text. The result is a ranked list: the first candidate
// is what Enter opens, and every other reading follows it so the choice is
// never hidden behind the mode chip.
export function resolveJump(text, { config: rawConfig, mode, lastRepo } = {}) {
  const config = normalizeJumpConfig(rawConfig)
  const activeMode = normalizeJumpMode(mode, config)
  const activeRepo = repoOfMode(activeMode)
  const fallbackRepo =
    activeRepo ?? normalizeRecentRepo(lastRepo, config) ?? config.github.repos[0] ?? null
  const fallbackOrg = config.github.org

  const input = stripInput(text)
  const result = {
    input,
    mode: activeMode,
    repo: activeRepo,
    config,
    candidates: [],
    hint: null,
  }
  if (!input) return result

  if (/^https?:\/\//i.test(input)) {
    return { ...result, candidates: [urlCandidate(input)] }
  }

  if (input === '#') {
    if (!fallbackRepo) {
      return { ...result, hint: 'Add a repo in Settings, or type org/repo#103.' }
    }
    return { ...result, candidates: [pullsCandidate(fallbackOrg, fallbackRepo)] }
  }

  const barePr = input.match(/^#\s*(\d+)$/)
  if (barePr) {
    if (!fallbackRepo) {
      return { ...result, hint: 'Add a repo in Settings, or type org/repo#103.' }
    }
    return {
      ...result,
      candidates: [prCandidate(fallbackOrg, fallbackRepo, barePr[1])],
    }
  }

  const hashRef = input.match(HASH_REF)
  if (hashRef) {
    const { org, repo } = splitRepoRef(hashRef[1], config)
    if (!repo) return { ...result, hint: 'No repo in that. Try norton-da#103.' }
    return {
      ...result,
      candidates: [
        hashRef[2]
          ? prCandidate(org, repo, hashRef[2])
          : pullsCandidate(org, repo),
      ],
    }
  }

  const spaceRef = input.match(SPACE_REF)
  if (spaceRef) {
    const { org, repo } = splitRepoRef(spaceRef[1], config)
    return { ...result, candidates: [prCandidate(org, repo, spaceRef[2])] }
  }

  const slashRef = input.match(SLASH_REF)
  if (slashRef) {
    const { org, repo } = splitRepoRef(slashRef[1], config)
    return { ...result, candidates: [prCandidate(org, repo, slashRef[2])] }
  }

  const jiraKey = input.match(JIRA_KEY)
  if (jiraKey) {
    // A configured repo whose name looks like an issue key (`release-2024`)
    // is still a repo; the exact name wins before the project reading.
    const named = config.github.repos.find(
      (repo) => repo.toLowerCase() === input.toLowerCase(),
    )
    if (named) {
      return { ...result, candidates: [repoCandidate(config.github.org, named)] }
    }
    return {
      ...result,
      candidates: [jiraCandidate(config, jiraKey[1], jiraKey[2])],
    }
  }

  if (DIGITS.test(input)) {
    const jira = jiraCandidate(config, config.jira.project, input)
    const pr = fallbackRepo
      ? prCandidate(fallbackOrg, fallbackRepo, input)
      : null
    const candidates = activeRepo ? [pr, jira] : [jira, pr]
    return { ...result, candidates: candidates.filter(Boolean) }
  }

  const pathRef = input.match(PATH_REF)
  if (pathRef) {
    return {
      ...result,
      candidates: [repoCandidate(pathRef[1], pathRef[2])],
    }
  }

  const repos = sortRepoMatches(config, input)
  if (repos.length > 0) return { ...result, candidates: repos }

  return {
    ...result,
    hint: 'No match. Try 117636, #103, or a repo name.',
  }
}

// The last few targets, newest first, one per URL. A stored recent is a
// candidate without its row actions: it is a place to return to, not a menu.
export function rememberJump(recent, candidate) {
  const list = Array.isArray(recent) ? recent : []
  if (!candidate || !RECENT_KINDS.has(candidate.kind) || !candidate.url) {
    return list.slice(0, MAX_RECENT)
  }

  const entry = {
    kind: candidate.kind,
    label: String(candidate.label ?? candidate.url),
    detail: String(candidate.detail ?? ''),
    url: candidate.url,
    repo: candidate.repo ?? null,
    number: candidate.number ?? null,
    project: candidate.project ?? null,
  }

  return [entry, ...list.filter((item) => item?.url !== entry.url)].slice(0, MAX_RECENT)
}

export function sanitizeRecent(list) {
  if (!Array.isArray(list)) return []
  const seen = new Set()
  const out = []

  for (const item of list) {
    if (!item || typeof item.url !== 'string' || !/^https?:\/\//i.test(item.url)) continue
    if (!RECENT_KINDS.has(item.kind) || seen.has(item.url)) continue
    seen.add(item.url)
    out.push({
      kind: item.kind,
      label: String(item.label ?? item.url),
      detail: String(item.detail ?? ''),
      url: item.url,
      repo: item.repo ?? null,
      number: item.number ?? null,
      project: item.project ?? null,
    })
    if (out.length === MAX_RECENT) break
  }

  return out
}
