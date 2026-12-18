// Comparing DB states. `capture` returns the canonical state: the revision, the
// whole document (tombstones included) and the last migration. Goldens are
// pretty-printed JSON, committed, and rewritten only with UPDATE_GOLDENS=1.

import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const GOLDEN_ROOT = join(HERE, 'golden')

export async function capture(api) {
  return api.document.snapshot()
}

function pointer(base, key) {
  return `${base}/${String(key).replace(/~/g, '~0').replace(/\//g, '~1')}`
}

// Structural diff. Arrays are compared by index, which is safe because the
// document's arrays (tag_keys) are sorted and its maps are keyed by id.
export function diff(expected, actual, path = '', out = []) {
  if (Object.is(expected, actual)) return out

  const expectedIsObject = expected !== null && typeof expected === 'object'
  const actualIsObject = actual !== null && typeof actual === 'object'
  if (!expectedIsObject || !actualIsObject) {
    out.push({ path: path || '/', expected, actual })
    return out
  }
  if (Array.isArray(expected) !== Array.isArray(actual)) {
    out.push({ path: path || '/', expected, actual })
    return out
  }

  const keys = new Set([...Object.keys(expected), ...Object.keys(actual)])
  for (const key of [...keys].sort()) {
    const next = pointer(path, key)
    if (!(key in expected)) {
      out.push({ path: next, expected: undefined, actual: actual[key] })
    } else if (!(key in actual)) {
      out.push({ path: next, expected: expected[key], actual: undefined })
    } else {
      diff(expected[key], actual[key], next, out)
    }
  }
  return out
}

export function formatDiff(label, changes, limit = 12) {
  if (changes.length === 0) return ''
  const lines = [`state differs from ${label} (${changes.length} change${changes.length === 1 ? '' : 's'})`]
  for (const change of changes.slice(0, limit)) {
    lines.push(`  ${change.path}`)
    lines.push(`      expected ${JSON.stringify(change.expected)}`)
    lines.push(`      actual   ${JSON.stringify(change.actual)}`)
  }
  if (changes.length > limit) lines.push(`  ... ${changes.length - limit} more`)
  return lines.join('\n')
}

export function createChecker({ scenario, update = process.env.UPDATE_GOLDENS === '1' } = {}) {
  if (!scenario) throw new Error('createChecker needs a scenario name')
  const dir = join(GOLDEN_ROOT, scenario)

  async function readGolden(name) {
    try {
      return JSON.parse(await readFile(join(dir, `${name}.json`), 'utf8'))
    } catch (error) {
      if (error.code === 'ENOENT') return null
      throw error
    }
  }

  async function writeGolden(name, state) {
    await mkdir(dir, { recursive: true })
    await writeFile(join(dir, `${name}.json`), `${JSON.stringify(state, null, 2)}\n`, 'utf8')
  }

  function compare(name, expected, actual) {
    const changes = diff(expected, actual)
    if (changes.length > 0) {
      const error = new Error(formatDiff(`${scenario}/${name}`, changes))
      error.changes = changes
      throw error
    }
  }

  return {
    // Records the state when UPDATE_GOLDENS=1 is set, otherwise compares it.
    async checkpoint(name, state) {
      if (update) return writeGolden(name, state)
      const expected = await readGolden(name)
      if (!expected) {
        throw new Error(`missing golden ${scenario}/${name}; run with UPDATE_GOLDENS=1 to create it`)
      }
      compare(name, expected, state)
    },

    // Always compares; never writes, even in update mode. This is the assertion
    // that a state really came back to where it was.
    async expectState(name, state) {
      const expected = await readGolden(name)
      if (!expected) {
        throw new Error(`missing golden ${scenario}/${name}; run with UPDATE_GOLDENS=1 to create it`)
      }
      compare(name, expected, state)
    },

    // For failed writes: nothing may have changed.
    expectUnchanged(before, after) {
      compare('the state before the rejected write', before, after)
    },
  }
}
