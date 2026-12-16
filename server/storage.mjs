import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import {
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { homedir } from 'node:os'
import { basename, dirname, join, relative, sep } from 'node:path'
import { CONFIG_DIR } from './config.mjs'

const run = promisify(execFile)

// Absolute paths because a LaunchAgent starts with a minimal PATH.
export const DU = '/usr/bin/du'
export const STORAGE_CACHE_FILE = join(CONFIG_DIR, 'storage.json')

const CACHE_VERSION = 1
const SCAN_TIMEOUT_MS = 5 * 60_000
const TTL_MS = 10 * 60_000

// `du -xk -d 1 ~` prints one "<KiB>\t<path>" line per directory one level below
// home plus the home total. `-x` keeps the walk on the boot volume, so mounted
// disks and network shares are neither scanned nor counted.
export function parseDu(text, { root = homedir(), limit = 10 } = {}) {
  const base = String(root ?? '').replace(/\/+$/, '') || '/'
  const rows = []
  let scannedBytes = 0

  for (const raw of String(text ?? '').split('\n')) {
    const match = raw.match(/^(\d+)\s+(.+?)\s*$/)
    if (!match) continue

    const blocks = Number(match[1])
    const path = match[2]
    if (!Number.isFinite(blocks) || !path) continue

    if (path === base || path === root) {
      scannedBytes = blocks * 1024
      continue
    }

    // Only direct children: anything nested is already part of a parent row.
    const rel = relative(base, path)
    if (!rel || rel.startsWith('..') || rel.split(sep).length !== 1) continue

    rows.push({ name: basename(rel), rel, path, bytes: blocks * 1024 })
  }

  rows.sort((a, b) => b.bytes - a.bytes || a.name.localeCompare(b.name))

  if (!scannedBytes) scannedBytes = rows.reduce((sum, row) => sum + row.bytes, 0)

  return { scannedBytes, items: rows.slice(0, limit) }
}

// A child process is killed at the timeout, but the part of its stdout that
// already arrived is still useful: a partial list beats an empty panel. du
// exits non-zero on unreadable folders for the same reason.
async function execDu(file, args) {
  try {
    const { stdout, stderr } = await run(file, args, {
      timeout: SCAN_TIMEOUT_MS,
      maxBuffer: 8 * 1024 * 1024,
    })
    return { stdout, stderr }
  } catch (error) {
    if (typeof error?.stdout === 'string') {
      return { stdout: error.stdout, stderr: error.stderr ?? '', failed: true }
    }
    throw error
  }
}

function errorLines(text) {
  return String(text ?? '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
}

export async function scanHome({ root = homedir(), limit = 10, exec = execDu } = {}) {
  const output = await exec(DU, ['-xk', '-d1', root])
  const stdout = typeof output === 'string' ? output : output?.stdout ?? ''
  const stderr = typeof output === 'string' ? '' : output?.stderr ?? ''
  const partial = typeof output === 'string' ? false : Boolean(output?.failed)
  const parsed = parseDu(stdout, { root, limit })

  // Nothing readable at all is an error, not an empty home.
  if (!parsed.items.length && partial) {
    const first = errorLines(stderr)[0] ?? 'du could not read the home folder'
    throw new Error(first.replace(/^du:\s*/, ''))
  }

  return { ...parsed, skipped: errorLines(stderr).length, partial }
}

function validItem(item) {
  return (
    item &&
    typeof item.name === 'string' &&
    typeof item.rel === 'string' &&
    typeof item.path === 'string' &&
    Number.isFinite(item.bytes)
  )
}

function readCache(file, root) {
  if (!file) return null
  try {
    const stored = JSON.parse(readFileSync(file, 'utf8'))
    if (stored?.version !== CACHE_VERSION || stored.root !== root) return null
    if (!Array.isArray(stored.items)) return null
    return {
      at: Number(stored.at) || 0,
      scannedBytes: Number(stored.scannedBytes) || 0,
      items: stored.items.filter(validItem),
      skipped: Number(stored.skipped) || 0,
      partial: Boolean(stored.partial),
      durationMs: Number(stored.durationMs) || 0,
    }
  } catch {
    return null
  }
}

function writeCache(file, root, result) {
  if (!file) return
  let temp = null
  try {
    mkdirSync(dirname(file), { recursive: true })
    temp = `${file}.${process.pid}.tmp`
    const payload = { version: CACHE_VERSION, root, ...result }
    writeFileSync(temp, `${JSON.stringify(payload, null, 2)}\n`, { mode: 0o600 })
    renameSync(temp, file)
  } catch {
    if (temp) {
      try {
        rmSync(temp, { force: true })
      } catch {
        // best effort
      }
    }
  }
}

// Disk usage is expensive (~30s for a large home folder), so a read returns
// whatever is cached and starts one background scan when the cache is stale.
// The page never waits on du: it polls `/api/monitor/storage` and gets the
// previous list with `scanning: true` until the new one is ready.
export function createStorageMonitor({
  root = homedir(),
  limit = 10,
  ttlMs = TTL_MS,
  cacheFile = STORAGE_CACHE_FILE,
  scan = () => scanHome({ root, limit }),
  now = Date.now,
} = {}) {
  let result = readCache(cacheFile, root)
  let error = null
  let startedAt = null
  let lastAttemptAt = 0
  let inflight = null

  function snapshot() {
    return {
      at: result?.at ?? null,
      root,
      limit,
      scannedBytes: result?.scannedBytes ?? 0,
      items: result?.items ?? [],
      scanning: Boolean(inflight),
      startedAt,
      error,
      skipped: result?.skipped ?? 0,
      partial: result?.partial ?? false,
      durationMs: result?.durationMs ?? 0,
    }
  }

  function start() {
    if (inflight) return inflight

    startedAt = now()
    lastAttemptAt = startedAt
    const started = startedAt

    inflight = (async () => {
      try {
        const next = await scan()
        result = {
          at: now(),
          scannedBytes: Number(next?.scannedBytes) || 0,
          items: Array.isArray(next?.items) ? next.items.filter(validItem).slice(0, limit) : [],
          skipped: Number(next?.skipped) || 0,
          partial: Boolean(next?.partial),
          durationMs: Math.max(0, now() - started),
        }
        error = null
        writeCache(cacheFile, root, result)
      } catch (caught) {
        error = { message: caught?.message ? String(caught.message) : 'Disk scan failed' }
      } finally {
        startedAt = null
        inflight = null
      }
    })()

    return inflight
  }

  return {
    root,
    async current({ fresh = false } = {}) {
      // A failed attempt counts as an attempt too, so a broken du does not
      // restart on every read; only a fresh request or the TTL retries it.
      const last = Math.max(result?.at ?? 0, lastAttemptAt)
      const stale = !last || now() - last >= ttlMs
      if (fresh || stale) start()
      return { at: now(), storage: snapshot() }
    },
    // Tests and shutdown paths can wait for the background scan to settle.
    idle() {
      return inflight ?? Promise.resolve()
    },
  }
}
