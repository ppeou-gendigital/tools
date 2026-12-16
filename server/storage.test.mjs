import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createStorageMonitor, parseDu, scanHome } from './storage.mjs'

const ROOT = '/home/test'

function duLine(kib, path) {
  return `${kib}\t${path}`
}

function item(rel, kib) {
  return { name: rel, rel, path: `${ROOT}/${rel}`, bytes: kib * 1024 }
}

function fixture() {
  let clock = 1000
  return {
    now: () => clock,
    advance: (ms) => {
      clock += ms
    },
  }
}

function cacheDir() {
  return mkdtempSync(join(tmpdir(), 'local-ops-storage-'))
}

test('du rows become direct children sorted by size', () => {
  const text = [
    duLine(400, `${ROOT}/Library/Caches`),
    duLine(100, `${ROOT}/.cache`),
    duLine(2048, `${ROOT}/Downloads`),
    duLine(512, `${ROOT}/Some Folder`),
    duLine(4096, ROOT),
  ].join('\n')

  const parsed = parseDu(text, { root: ROOT })
  assert.equal(parsed.scannedBytes, 4096 * 1024)
  assert.deepEqual(
    parsed.items.map((row) => row.rel),
    ['Downloads', 'Some Folder', '.cache'],
  )
  assert.deepEqual(parsed.items[1], item('Some Folder', 512))
})

test('nested rows, the root row, and paths outside the root are dropped', () => {
  const text = [
    duLine(100, `${ROOT}/a`),
    duLine(50, `${ROOT}/a/b`),
    duLine(30, `${ROOT}/../elsewhere`),
    duLine(9999, ROOT),
  ].join('\n')

  const parsed = parseDu(text, { root: ROOT })
  assert.deepEqual(parsed.items.map((row) => row.rel), ['a'])
})

test('the list is limited and ties fall back to the name', () => {
  const text = [
    ...Array.from({ length: 12 }, (_, index) => duLine(100 + index, `${ROOT}/dir${index}`)),
    duLine(200, `${ROOT}/beta`),
    duLine(200, `${ROOT}/alpha`),
    duLine(5000, ROOT),
  ].join('\n')

  const parsed = parseDu(text, { root: ROOT, limit: 3 })
  assert.equal(parsed.items.length, 3)
  assert.deepEqual(parsed.items.map((row) => row.name), ['alpha', 'beta', 'dir11'])
})

test('hidden folders are listed', () => {
  const text = [duLine(300, `${ROOT}/.npm`), duLine(1000, ROOT)].join('\n')
  const parsed = parseDu(text, { root: ROOT })
  assert.deepEqual(parsed.items.map((row) => row.rel), ['.npm'])
})

test('scanHome reports permission errors as a partial scan', async () => {
  const exec = async () => ({
    stdout: [duLine(200, `${ROOT}/Library`), duLine(500, ROOT)].join('\n'),
    stderr: 'du: /home/test/private: Permission denied\n',
    failed: true,
  })

  const result = await scanHome({ root: ROOT, exec })
  assert.deepEqual(result.items.map((row) => row.rel), ['Library'])
  assert.equal(result.scannedBytes, 500 * 1024)
  assert.equal(result.skipped, 1)
  assert.equal(result.partial, true)
})

test('scanHome rejects when nothing was readable', async () => {
  const exec = async () => ({
    stdout: '',
    stderr: 'du: /home/test: Permission denied',
    failed: true,
  })

  await assert.rejects(scanHome({ root: ROOT, exec }), /Permission denied/)
})

test('a read returns the previous result and starts one background scan', async () => {
  let resolve
  let scans = 0
  const gate = new Promise((done) => {
    resolve = done
  })
  const { now } = fixture()

  const monitor = createStorageMonitor({
    root: ROOT,
    cacheFile: null,
    now,
    scan: async () => {
      scans += 1
      await gate
      return { scannedBytes: 1024, items: [item('Library', 1)] }
    },
  })

  const first = await monitor.current()
  assert.equal(first.storage.scanning, true)
  assert.deepEqual(first.storage.items, [])
  assert.equal(scans, 1)

  const shared = await monitor.current({ fresh: true })
  assert.equal(shared.storage.scanning, true)
  assert.equal(scans, 1, 'a fresh read joins the in-flight scan')

  resolve()
  await monitor.idle()

  const next = await monitor.current()
  assert.equal(next.storage.scanning, false)
  assert.equal(next.storage.at, 1000)
  assert.equal(next.storage.scannedBytes, 1024)
  assert.deepEqual(next.storage.items, [item('Library', 1)])
  assert.equal(scans, 1)
})

test('the cache expires after the TTL and fresh skips it', async () => {
  let scans = 0
  const { now, advance } = fixture()
  const monitor = createStorageMonitor({
    root: ROOT,
    cacheFile: null,
    ttlMs: 1000,
    now,
    scan: async () => {
      scans += 1
      return { scannedBytes: 1024, items: [item('Library', 1)] }
    },
  })

  await monitor.current()
  await monitor.idle()
  await monitor.current()
  await monitor.idle()
  assert.equal(scans, 1)

  advance(1001)
  await monitor.current()
  await monitor.idle()
  assert.equal(scans, 2)

  await monitor.current({ fresh: true })
  await monitor.idle()
  assert.equal(scans, 3)
})

test('a failed scan keeps the previous rows and exposes the error', async () => {
  let scans = 0
  const { now, advance } = fixture()
  const monitor = createStorageMonitor({
    root: ROOT,
    cacheFile: null,
    ttlMs: 1000,
    now,
    scan: async () => {
      scans += 1
      if (scans > 1) throw new Error('du timed out')
      return { scannedBytes: 1024, items: [item('Library', 1)] }
    },
  })

  await monitor.current()
  await monitor.idle()
  advance(1001)
  await monitor.current()
  await monitor.idle()

  const next = await monitor.current()
  assert.equal(next.storage.error.message, 'du timed out')
  assert.deepEqual(next.storage.items, [item('Library', 1)])
  assert.equal(next.storage.scanning, false)
})

test('a successful scan is cached on disk and reused after a restart', async () => {
  const dir = cacheDir()
  const cacheFile = join(dir, 'storage.json')
  const { now } = fixture()
  let scans = 0

  try {
    const first = createStorageMonitor({
      root: ROOT,
      cacheFile,
      now,
      scan: async () => {
        scans += 1
        return { scannedBytes: 2048, items: [item('Downloads', 2)] }
      },
    })
    await first.current()
    await first.idle()
    assert.equal(scans, 1)
    assert.equal(JSON.parse(readFileSync(cacheFile, 'utf8')).version, 1)

    const second = createStorageMonitor({
      root: ROOT,
      cacheFile,
      now,
      scan: async () => {
        scans += 1
        return { scannedBytes: 0, items: [] }
      },
    })
    const restored = await second.current()
    assert.equal(restored.storage.scanning, false)
    assert.deepEqual(restored.storage.items, [item('Downloads', 2)])
    assert.equal(scans, 1)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('a cache for another root or a broken file is ignored', async () => {
  const dir = cacheDir()
  const cacheFile = join(dir, 'storage.json')
  const { now } = fixture()
  let scans = 0

  try {
    writeFileSync(
      cacheFile,
      JSON.stringify({ version: 1, root: '/somewhere/else', at: 1, items: [] }),
    )
    const otherRoot = createStorageMonitor({
      root: ROOT,
      cacheFile,
      now,
      scan: async () => {
        scans += 1
        return { scannedBytes: 0, items: [] }
      },
    })
    await otherRoot.current()
    await otherRoot.idle()
    assert.equal(scans, 1)

    writeFileSync(cacheFile, '{ not json')
    const broken = createStorageMonitor({
      root: ROOT,
      cacheFile,
      now,
      scan: async () => {
        scans += 1
        return { scannedBytes: 0, items: [] }
      },
    })
    await broken.current()
    await broken.idle()
    assert.equal(scans, 2)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
