// The API and DB tiers must run under Node with no browser and no ambient
// randomness. This guard fails the suite if one of those creeps in, because that
// is exactly how a "pure" layer stops being testable.

import test from 'node:test'
import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = join(HERE, '..', '..')
const ROOTS = [join(ROOT, 'src', 'api'), join(ROOT, 'src', 'db')]

// The one file allowed to touch a browser API: it is the boundary the API tier
// is written against, and the contract suite runs it under fake-indexeddb.
const BOUNDARY = new Set([join(ROOT, 'src', 'db', 'indexeddb.js')])

const FORBIDDEN = [
  { pattern: /\bchrome\.[a-z]/i, why: 'chrome.* belongs in platform/, part 2' },
  { pattern: /\bwindow\.[a-z]/i, why: 'window belongs in the UI tier' },
  { pattern: /\bdocument\.(querySelector|createElement|getElementById|body)/, why: 'DOM access belongs in the UI tier' },
  { pattern: /\bindexedDB\b/, why: 'IndexedDB belongs in db/, part 2' },
  { pattern: /\b(localStorage|sessionStorage)\b/, why: 'settings storage belongs in platform/' },
  { pattern: /\bDate\.now\s*\(/, why: 'use the injected clock' },
  { pattern: /\bMath\.random\s*\(/, why: 'use the injected random source' },
  { pattern: /\bcrypto\.randomUUID\s*\(/, why: 'use uuidv7 with the injected random source' },
  { pattern: /\bfetch\s*\(/, why: 'network calls belong in the be tier, part 2' },
  { pattern: /\bsetTimeout\b|\bsetInterval\b/, why: 'timers belong outside the pure tree' },
]

// Line and block comments describe rules; only code counts.
function stripComments(source) {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
}

async function walk(dir) {
  const files = []
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) {
      if (entry.name === 'fixtures' || entry.name === 'golden') continue
      files.push(...(await walk(full)))
    } else if (entry.name.endsWith('.js') && !entry.name.endsWith('.test.js')) {
      files.push(full)
    }
  }
  return files
}

test('the pure tree has no browser globals and no ambient clocks', async () => {
  const offences = []
  for (const root of ROOTS) {
    for (const file of await walk(root)) {
      if (BOUNDARY.has(file)) continue
      const source = stripComments(await readFile(file, 'utf8'))
      for (const rule of FORBIDDEN) {
        if (rule.pattern.test(source)) {
          offences.push(`${relative(ROOT, file)}: ${rule.why}`)
        }
      }
    }
  }
  assert.deepEqual(offences, [])
})
