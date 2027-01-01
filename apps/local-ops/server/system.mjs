import os from 'node:os'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const run = promisify(execFile)

async function execText(file, args) {
  const { stdout } = await run(file, args, { timeout: 4000, maxBuffer: 2 * 1024 * 1024 })
  return stdout
}

// "Pages free: 69002." and a "(page size of 16384 bytes)" header.
export function parseVmStat(text) {
  const source = String(text ?? '')
  const pageSize = Number(source.match(/page size of (\d+) bytes/)?.[1]) || 4096
  const pages = {}

  for (const raw of source.split('\n')) {
    const match = raw.match(/^\s*"?([A-Za-z][^:"]*)"?:\s+(\d+)\.?\s*$/)
    if (!match) continue
    const key = match[1]
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '')
    pages[key] = Number(match[2])
  }

  return { pageSize, pages }
}

function toBytes(value, unit) {
  const scale = { '': 1, K: 1024, M: 1024 ** 2, G: 1024 ** 3, T: 1024 ** 4, P: 1024 ** 5 }
  return Number(value || 0) * (scale[String(unit ?? '').toUpperCase()] ?? 1)
}

// `sysctl -n vm.swapusage` → "total = 2048.00M  used = 512.50M  free = ..."
export function parseSwap(text) {
  const match = (name) =>
    String(text ?? '').match(new RegExp(`${name}\\s*=\\s*([\\d.]+)\\s*([KMGTP]?)`, 'i'))
  const total = match('total')
  const used = match('used')
  const free = match('free')
  return {
    total: total ? toBytes(total[1], total[2]) : 0,
    used: used ? toBytes(used[1], used[2]) : 0,
    free: free ? toBytes(free[1], free[2]) : 0,
  }
}

// `df -kP` prints 1024-byte blocks; the Capacity column is already a percent.
export function parseDf(text) {
  for (const raw of String(text ?? '').split('\n')) {
    const fields = raw.trim().split(/\s+/)
    if (fields.length < 6 || fields[0] === 'Filesystem') continue
    const blocks = Number(fields[1])
    const used = Number(fields[2])
    const available = Number(fields[3])
    if (![blocks, used, available].every(Number.isFinite)) continue
    return {
      filesystem: fields[0],
      mount: fields.slice(5).join(' '),
      total: blocks * 1024,
      used: used * 1024,
      available: available * 1024,
      capacity: Number(String(fields[4]).replace('%', '')) || 0,
    }
  }
  return null
}

// netstat repeats each interface twice (link row + address row) with identical
// counters. Keep the larger reading per interface and take the address from the
// row that is not the MAC/link row.
export function parseNetstat(text) {
  const interfaces = {}

  for (const raw of String(text ?? '').split('\n')) {
    const fields = raw.trim().split(/\s+/)
    if (fields.length < 10 || fields[0] === 'Name') continue
    const name = fields[0]
    const network = fields[2]
    const address = fields[3]
    const rxBytes = Number(fields[6])
    const txBytes = Number(fields[9])
    if (!Number.isFinite(rxBytes) || !Number.isFinite(txBytes)) continue

    const current = interfaces[name] ?? { name, address: '', rxBytes: 0, txBytes: 0 }
    current.rxBytes = Math.max(current.rxBytes, rxBytes)
    current.txBytes = Math.max(current.txBytes, txBytes)
    if (!current.address && address && !network.startsWith('<')) current.address = address
    interfaces[name] = current
  }

  return interfaces
}

export function parseRouteDefault(text) {
  const source = String(text ?? '')
  return {
    interface: source.match(/interface:\s*(\S+)/)?.[1] ?? '',
    gateway: source.match(/gateway:\s*(\S+)/)?.[1] ?? '',
  }
}

export function memoryFrom({ vmStat, total, swap = {} }) {
  const pageSize = vmStat?.pageSize ?? 4096
  const pages = vmStat?.pages ?? {}
  // free + inactive + speculative is the closest cheap stand-in for what macOS
  // can hand back without compressing or swapping.
  const reclaimable =
    (pages.pages_free ?? 0) + (pages.pages_inactive ?? 0) + (pages.pages_speculative ?? 0)
  const available = Math.max(0, Math.min(total, reclaimable * pageSize))

  return {
    total,
    used: Math.max(0, total - available),
    available,
    active: (pages.pages_active ?? 0) * pageSize,
    wired: (pages.pages_wired_down ?? 0) * pageSize,
    compressed: (pages.pages_occupied_by_compressor ?? 0) * pageSize,
    purgeable: (pages.pages_purgeable ?? 0) * pageSize,
    swapTotal: swap.total ?? 0,
    swapUsed: swap.used ?? 0,
  }
}

export function computeRates(previous, next) {
  if (!previous || !next) return { rxRate: null, txRate: null }
  const seconds = (next.at - previous.at) / 1000
  if (!Number.isFinite(seconds) || seconds <= 0) return { rxRate: null, txRate: null }
  return {
    rxRate: Math.max(0, (next.rxBytes - previous.rxBytes) / seconds),
    txRate: Math.max(0, (next.txBytes - previous.txBytes) / seconds),
  }
}

// Two cumulative /proc-like snapshots; the first sample has nothing to compare.
export function cpuUsage(previous, next) {
  if (!previous || !next || next.total <= previous.total) return null
  const total = next.total - previous.total
  const idle = next.idle - previous.idle
  return Math.max(0, Math.min(100, ((total - idle) / total) * 100))
}

function cpuTotals() {
  let idle = 0
  let total = 0
  for (const cpu of os.cpus()) {
    const times = cpu.times
    idle += times.idle
    total += times.user + times.nice + times.sys + times.idle + times.irq
  }
  return { idle, total }
}

export function createSystemMonitor({
  exec = execText,
  now = Date.now,
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  staleMs = 15000,
  gapMs = 900,
} = {}) {
  let previousCpu = null
  let previousNet = null
  let previousAt = null

  async function read(file, args) {
    try {
      return await exec(file, args)
    } catch {
      return ''
    }
  }

  async function sample() {
    const at = now()
    const [dfText, vmText, swapText, netText, routeText] = await Promise.all([
      read('/bin/df', ['-kP', '/System/Volumes/Data']),
      read('/usr/bin/vm_stat', []),
      read('/usr/sbin/sysctl', ['-n', 'vm.swapusage']),
      read('/usr/sbin/netstat', ['-ibn']),
      read('/sbin/route', ['-n', 'get', 'default']),
    ])

    let disk = parseDf(dfText)
    if (!disk) disk = parseDf(await read('/bin/df', ['-kP', '/']))

    const vmStat = parseVmStat(vmText)
    const memory = memoryFrom({ vmStat, total: os.totalmem(), swap: parseSwap(swapText) })

    const totals = cpuTotals()
    const usage = cpuUsage(previousCpu, totals)
    previousCpu = totals
    previousAt = at

    const interfaces = parseNetstat(netText)
    const route = parseRouteDefault(routeText)
    const primary =
      (route.interface && interfaces[route.interface] ? route.interface : '') ||
      (interfaces.en0 ? 'en0' : Object.keys(interfaces)[0] ?? '')
    const iface = primary ? interfaces[primary] : null
    const rates =
      iface && previousNet?.name === primary
        ? computeRates(previousNet, { at, rxBytes: iface.rxBytes, txBytes: iface.txBytes })
        : { rxRate: null, txRate: null }
    if (iface) previousNet = { name: primary, at, rxBytes: iface.rxBytes, txBytes: iface.txBytes }

    return {
      at,
      hostname: os.hostname(),
      uptime: os.uptime(),
      cpu: {
        usage: usage == null ? null : Math.round(usage * 10) / 10,
        load: os.loadavg(),
        cores: os.cpus().length,
        model: os.cpus()[0]?.model ?? '',
      },
      memory,
      disk,
      network: {
        interface: primary || '—',
        address: iface?.address ?? '',
        gateway: route.gateway,
        rxBytes: iface?.rxBytes ?? 0,
        txBytes: iface?.txBytes ?? 0,
        rxRate: rates.rxRate,
        txRate: rates.txRate,
      },
    }
  }

  return {
    sample,

    // On-demand reads: CPU and network are deltas, so a request that arrives
    // long after the previous one would otherwise average over minutes (or
    // report nothing at all on a cold start). Sampling twice ~900ms apart makes
    // the figures describe the last second, which is what a Refresh button means.
    async current() {
      const fresh = previousAt != null && now() - previousAt <= staleMs
      if (fresh) return sample()

      await sample()
      await sleep(gapMs)
      return sample()
    },
  }
}
