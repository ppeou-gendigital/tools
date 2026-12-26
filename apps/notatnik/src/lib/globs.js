// A small glob matcher for ignore lists, editorconfig sections and
// find-in-files filters. Supports *, **, ?, {a,b} and character classes.

function escapeLiteral(char) {
  return char.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function expandBraces(pattern) {
  const open = pattern.indexOf('{')
  if (open === -1) return [pattern]
  const close = pattern.indexOf('}', open)
  if (close === -1) return [pattern]
  const head = pattern.slice(0, open)
  const body = pattern.slice(open + 1, close)
  const tail = pattern.slice(close + 1)
  return body
    .split(',')
    .flatMap((choice) => expandBraces(`${head}${choice}${tail}`))
}

function compile(pattern) {
  let out = ''
  for (let i = 0; i < pattern.length; i += 1) {
    const char = pattern[i]
    if (char === '*') {
      if (pattern[i + 1] === '*') {
        i += 1
        if (pattern[i + 1] === '/') {
          i += 1
          out += '(?:.*/)?'
        } else {
          out += '.*'
        }
      } else {
        out += '[^/]*'
      }
    } else if (char === '?') {
      out += '[^/]'
    } else if (char === '[') {
      const close = pattern.indexOf(']', i + 1)
      if (close === -1) {
        out += '\\['
      } else {
        const body = pattern.slice(i + 1, close).replace(/\\/g, '\\\\')
        out += `[${body.startsWith('!') ? `^${body.slice(1)}` : body}]`
        i = close
      }
    } else {
      out += escapeLiteral(char)
    }
  }
  return out
}

const cache = new Map()

export function globToRegExp(pattern, { dot = true } = {}) {
  const key = `${dot ? 'dot' : 'nodot'}:${pattern}`
  const cached = cache.get(key)
  if (cached) return cached
  const alternatives = expandBraces(String(pattern))
    .map((entry) => compile(entry))
    .join('|')
  const prefix = dot ? '' : '(?!\\.)'
  const re = new RegExp(`^${prefix}(?:${alternatives})$`, 'i')
  cache.set(key, re)
  return re
}

export function matchGlob(path, pattern) {
  return globToRegExp(pattern).test(path)
}

export function matchAnyGlob(path, patterns = []) {
  return patterns.some((pattern) => matchGlob(path, pattern))
}

export function matchEditorConfigPattern(path, pattern) {
  if (!pattern.includes('/')) {
    const name = path.split('/').at(-1) ?? path
    return matchGlob(name, pattern)
  }
  return matchGlob(path, pattern)
}

export const DEFAULT_IGNORES = [
  '**/node_modules',
  '**/.git',
  '**/.svn',
  '**/.hg',
  '**/dist',
  '**/build',
  '**/.next',
  '**/.cache',
  '**/coverage',
  '**/*.min.js',
  '**/*.map',
  '**/.DS_Store',
]

export function shouldIgnore(path, ignores = DEFAULT_IGNORES, { hidden = true } = {}) {
  const name = path.split('/').at(-1) ?? path
  if (!hidden && name.startsWith('.')) return true
  return ignores.some((pattern) => {
    const normalized = pattern.replace(/^\.\//, '')
    if (matchGlob(path, normalized)) return true
    const simplified = normalized.replace(/^\*\*\//, '')
    if (matchGlob(name, simplified)) return true
    // A directory ignore like node_modules must also cover everything below it,
    // not only the directory itself.
    if (path.includes('/') && path.split('/').some((segment) => matchGlob(segment, simplified))) return true
    return false
  })
}
