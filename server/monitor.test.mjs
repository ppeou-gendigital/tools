import test from 'node:test'
import assert from 'node:assert/strict'
import { createMonitor } from './monitor.mjs'

function fixture() {
  let clock = 1000
  const calls = { system: 0, storage: 0, processes: 0, ports: 0, storageFresh: null }
  const system = {
    async current() {
      calls.system += 1
      return { at: clock, hostname: 'test-mac', cpu: { usage: 10 } }
    },
  }
  const storage = {
    async current(options = {}) {
      calls.storage += 1
      calls.storageFresh = options.fresh ?? false
      return {
        at: clock,
        storage: {
          at: clock,
          root: '/home/test',
          scannedBytes: 2048,
          items: [{ name: 'Library', rel: 'Library', path: '/home/test/Library', bytes: 2048 }],
          scanning: false,
        },
      }
    },
  }
  const ports = async () => {
    calls.ports += 1
    return [
      { port: 3000, dev: true, process: 'node' },
      { port: 5000, dev: false, process: 'ControlCenter' },
    ]
  }
  const processes = async () => {
    calls.processes += 1
    return { apps: { memory: [], cpu: [] }, total: { count: 0 } }
  }

  const monitor = createMonitor({
    system,
    storage,
    ports,
    processes,
    now: () => clock,
    serverPid: 700,
    ttlMs: 2000,
  })

  return { monitor, calls, advance: (ms) => (clock += ms) }
}

test('a snapshot joins the four sections and counts the ports', async () => {
  const { monitor, calls } = fixture()
  const snapshot = await monitor.snapshot()

  assert.equal(snapshot.system.hostname, 'test-mac')
  assert.equal(snapshot.storage.root, '/home/test')
  assert.equal(snapshot.storage.items.length, 1)
  assert.equal(snapshot.processes.total.count, 0)
  assert.equal(snapshot.ports.length, 2)
  assert.deepEqual(snapshot.counts, { ports: 2, dev: 1 })
  assert.equal(snapshot.serverPid, 700)
  assert.deepEqual(calls, {
    system: 1,
    storage: 1,
    processes: 1,
    ports: 1,
    storageFresh: false,
  })
})

test('each section is cached on its own and fresh skips the cache', async () => {
  const { monitor, calls, advance } = fixture()
  await monitor.ports()
  await monitor.ports()
  assert.equal(calls.ports, 1)
  assert.equal(calls.system, 0)
  assert.equal(calls.storage, 0)
  assert.equal(calls.processes, 0)

  await monitor.ports({ fresh: true })
  assert.equal(calls.ports, 2)

  advance(2001)
  await monitor.ports()
  assert.equal(calls.ports, 3)
})

test('one section route returns only its own slice', async () => {
  const { monitor } = fixture()
  const ports = await monitor.ports()
  assert.deepEqual(Object.keys(ports).sort(), ['at', 'counts', 'ports', 'serverPid'])

  const system = await monitor.system()
  assert.deepEqual(Object.keys(system).sort(), ['at', 'serverPid', 'system'])
  assert.equal(system.system.hostname, 'test-mac')

  const storage = await monitor.storage()
  assert.deepEqual(Object.keys(storage).sort(), ['at', 'serverPid', 'storage'])
  assert.equal(storage.storage.root, '/home/test')

  const processes = await monitor.processes()
  assert.deepEqual(Object.keys(processes).sort(), ['at', 'processes', 'serverPid'])
})

test('a fresh storage read asks the storage monitor to rescan', async () => {
  const { monitor, calls } = fixture()
  await monitor.storage()
  assert.equal(calls.storageFresh, false)

  await monitor.storage({ fresh: true })
  assert.equal(calls.storageFresh, true)
})

test('simultaneous requests share one collection', async () => {
  const { monitor, calls } = fixture()
  await Promise.all([monitor.snapshot(), monitor.snapshot(), monitor.snapshot()])
  assert.deepEqual(calls, {
    system: 1,
    storage: 1,
    processes: 1,
    ports: 1,
    storageFresh: false,
  })
})

test('an empty ports list still counts and joins the snapshot', async () => {
  const monitor = createMonitor({
    system: { current: async () => ({ at: 1, hostname: 'x' }) },
    storage: {
      current: async () => ({
        at: 1,
        storage: { at: 1, root: '/home/test', scannedBytes: 0, items: [], scanning: false },
      }),
    },
    processes: async () => ({ total: { count: 2 } }),
    ports: async () => [],
    now: () => 1,
  })
  const snapshot = await monitor.snapshot()
  assert.equal(snapshot.system.hostname, 'x')
  assert.deepEqual(snapshot.storage.items, [])
  assert.equal(snapshot.processes.total.count, 2)
  assert.deepEqual(snapshot.counts, { ports: 0, dev: 0 })
})
