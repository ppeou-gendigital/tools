import test from 'node:test'
import assert from 'node:assert/strict'
import {
  computeRates,
  cpuUsage,
  createSystemMonitor,
  memoryFrom,
  parseDf,
  parseNetstat,
  parseRouteDefault,
  parseSwap,
  parseVmStat,
} from './system.mjs'

const VM = `Mach Virtual Memory Statistics: (page size of 16384 bytes)
Pages free:                                    69002.
Pages active:                                1640959.
Pages inactive:                              1629005.
Pages speculative:                             15793.
Pages throttled:                                   0.
Pages wired down:                             361535.
Pages purgeable:                               38321.
Pages occupied by compressor:                 417505.
"Translation faults":                     1328210673.
`

const NETSTAT = `Name       Mtu   Network       Address            Ipkts Ierrs     Ibytes    Opkts Oerrs     Obytes  Coll
lo0        16384 <Link#1>                       100     0     5000     100     0     5000     0
lo0        16384 127           127.0.0.1        100     -     5000     100     -     5000     -
en0        1500  <Link#15>   c0:c7:db:35:09:16 200     0     9000     300     0     7000     0
en0        1500  10.10.1/24    10.10.1.158     200     -     9000     300     -     7000     -
`

const DF = `Filesystem   1024-blocks      Used  Available Capacity  Mounted on
/dev/disk3s5  1948404040 172428816 1750242172     9%    /System/Volumes/Data
`

test('vm_stat exposes the page size and snake_case counters', () => {
  const parsed = parseVmStat(VM)
  assert.equal(parsed.pageSize, 16384)
  assert.equal(parsed.pages.pages_free, 69002)
  assert.equal(parsed.pages.pages_occupied_by_compressor, 417505)
  assert.equal(parsed.pages.translation_faults, 1328210673)
})

test('swap sizes convert to bytes', () => {
  const swap = parseSwap('total = 2048.00M  used = 512.50M  free = 1535.50M  (encrypted)')
  assert.equal(swap.total, 2048 * 1024 ** 2)
  assert.equal(swap.used, 512.5 * 1024 ** 2)
  assert.equal(parseSwap('').total, 0)
})

test('df k-blocks and capacity are parsed', () => {
  const disk = parseDf(DF)
  assert.equal(disk.mount, '/System/Volumes/Data')
  assert.equal(disk.total, 1948404040 * 1024)
  assert.equal(disk.used, 172428816 * 1024)
  assert.equal(disk.capacity, 9)
  assert.equal(parseDf('Filesystem 1024-blocks\n'), null)
})

test('netstat keeps one counter set and the real address per interface', () => {
  const interfaces = parseNetstat(NETSTAT)
  assert.deepEqual(interfaces.en0, {
    name: 'en0',
    address: '10.10.1.158',
    rxBytes: 9000,
    txBytes: 7000,
  })
  assert.equal(interfaces.lo0.address, '127.0.0.1')
})

test('route output identifies the default interface', () => {
  const route = parseRouteDefault(`   route to: default
    gateway: 10.10.1.1
  interface: en0
`)
  assert.deepEqual(route, { interface: 'en0', gateway: '10.10.1.1' })
})

test('memory subtracts reclaimable pages and keeps the breakdown', () => {
  const total = 64 * 1024 ** 3
  const memory = memoryFrom({ vmStat: parseVmStat(VM), total, swap: { total: 100, used: 25 } })
  const page = 16384
  const available = (69002 + 1629005 + 15793) * page
  assert.equal(memory.available, available)
  assert.equal(memory.used, total - available)
  assert.equal(memory.wired, 361535 * page)
  assert.equal(memory.compressed, 417505 * page)
  assert.equal(memory.swapUsed, 25)
})

test('rates are deltas over elapsed seconds and never negative', () => {
  assert.deepEqual(
    computeRates(
      { at: 1000, rxBytes: 1000, txBytes: 500 },
      { at: 3000, rxBytes: 5000, txBytes: 2500 },
    ),
    { rxRate: 2000, txRate: 1000 },
  )
  assert.deepEqual(
    computeRates(
      { at: 1000, rxBytes: 9000, txBytes: 9000 },
      { at: 2000, rxBytes: 100, txBytes: 100 },
    ),
    { rxRate: 0, txRate: 0 },
  )
  assert.deepEqual(computeRates(null, { at: 1, rxBytes: 1, txBytes: 1 }), {
    rxRate: null,
    txRate: null,
  })
})

test('cpu usage comes from idle deltas and waits for a second sample', () => {
  assert.equal(cpuUsage(null, { idle: 50, total: 100 }), null)
  assert.equal(cpuUsage({ idle: 10, total: 100 }, { idle: 10, total: 100 }), null)
  assert.equal(cpuUsage({ idle: 10, total: 100 }, { idle: 30, total: 200 }), 80)
})

test('a sample composes the parsers and needs two calls for a CPU figure', async () => {
  const outputs = {
    '/usr/bin/vm_stat': VM,
    '/usr/sbin/sysctl': 'total = 0.00M  used = 0.00M  free = 0.00M  (encrypted)',
    '/usr/sbin/netstat': NETSTAT,
    '/sbin/route': 'gateway: 10.10.1.1\ninterface: en0\n',
    '/bin/df': DF,
  }
  const monitor = createSystemMonitor({
    exec: async (file) => outputs[file] ?? '',
    now: (() => {
      let clock = 0
      return () => (clock += 1000)
    })(),
  })

  const first = await monitor.sample()
  assert.equal(first.cpu.usage, null)
  assert.ok(first.memory.total > 0)
  assert.ok(first.memory.used > 0)
  assert.equal(first.disk.mount, '/System/Volumes/Data')
  assert.equal(first.network.interface, 'en0')
  assert.equal(first.network.address, '10.10.1.158')
  assert.equal(first.network.rxRate, null)
  assert.equal(first.system, undefined)
  assert.equal(first.processes, undefined)

  const second = await monitor.sample()
  assert.ok(second.cpu.usage === null || typeof second.cpu.usage === 'number')
  assert.equal(second.network.rxRate, 0)
  assert.equal(second.network.txRate, 0)
})

test('a stale monitor takes two reads ~900ms apart; a warm one takes one', async () => {
  const outputs = {
    '/usr/bin/vm_stat': VM,
    '/usr/sbin/sysctl': 'total = 0.00M  used = 0.00M  free = 0.00M  (encrypted)',
    '/usr/sbin/netstat': NETSTAT,
    '/sbin/route': 'gateway: 10.10.1.1\ninterface: en0\n',
    '/bin/df': DF,
  }
  const sleeps = []
  let reads = 0
  const monitor = createSystemMonitor({
    exec: async (file) => {
      reads += 1
      return outputs[file] ?? ''
    },
    now: (() => {
      let clock = 0
      return () => (clock += 1000)
    })(),
    sleep: async (ms) => sleeps.push(ms),
  })

  const first = await monitor.current()
  assert.deepEqual(sleeps, [900])
  assert.equal(reads, 10)
  assert.equal(first.network.rxRate, 0)

  const second = await monitor.current()
  assert.deepEqual(sleeps, [900])
  assert.equal(reads, 15)
  assert.equal(second.network.rxRate, 0)
})
