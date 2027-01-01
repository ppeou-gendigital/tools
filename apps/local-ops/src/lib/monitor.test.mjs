import test from 'node:test'
import assert from 'node:assert/strict'
import {
  filterPorts,
  formatBytes,
  formatLoad,
  formatPercent,
  formatRate,
  formatUptime,
  portKey,
  portUrl,
} from './monitor.js'

test('bytes use decimal units with one decimal below a hundred', () => {
  assert.equal(formatBytes(0), '0 B')
  assert.equal(formatBytes(999), '999 B')
  assert.equal(formatBytes(1500), '1.5 KB')
  assert.equal(formatBytes(24_490_000_000), '24.5 GB')
  assert.equal(formatBytes(44_230_000_000), '44.2 GB')
  assert.equal(formatBytes(68_720_000_000), '68.7 GB')
  assert.equal(formatBytes(172_428_816 * 1024), '177 GB')
  assert.equal(formatBytes(1_995_165_736_960), '2.0 TB')
  assert.equal(formatBytes(null), '—')
  assert.equal(formatBytes(-1), '—')
})

test('rates and percentages degrade to a dash', () => {
  assert.equal(formatRate(2000), '2.0 KB/s')
  assert.equal(formatRate(null), '—')
  assert.equal(formatPercent(9.4), '9%')
  assert.equal(formatPercent(7.25, 1), '7.3%')
  assert.equal(formatPercent(undefined), '—')
})

test('load, uptime, and port helpers stay compact', () => {
  assert.equal(formatLoad([2.1234, 1.5, 0]), '2.12 · 1.50 · 0.00')
  assert.equal(formatUptime(60), '1m')
  assert.equal(formatUptime(3 * 3600 + 4 * 60), '3h 4m')
  assert.equal(formatUptime(2 * 86400 + 5 * 3600), '2d 5h')
  assert.equal(portUrl(3000), 'http://localhost:3000')
  assert.equal(portKey({ pid: 11, port: 3000 }), '11-3000')
})

const PORTS = [
  { pid: 1, port: 3000, dev: true, process: 'node', project: 'app', bind: 'localhost', dir: '/Users/me/app', command: 'node server.js' },
  { pid: 2, port: 9222, dev: false, process: 'Google Chrome', project: '', bind: 'localhost', dir: '/', command: 'Chrome' },
  { pid: 3, port: 4599, dev: true, process: 'Python', project: 'site', bind: '*', dir: '/Users/me/site', command: 'python -m http.server' },
]

test('the ports filter defaults to dev and can widen to all', () => {
  assert.deepEqual(
    filterPorts(PORTS).map((entry) => entry.port),
    [3000, 4599],
  )
  assert.equal(filterPorts(PORTS, { mode: 'all' }).length, 3)
})

test('search matches port, process, project, bind, and command', () => {
  assert.deepEqual(filterPorts(PORTS, { query: '3000' }).map((entry) => entry.port), [3000])
  assert.deepEqual(filterPorts(PORTS, { query: 'python' }).map((entry) => entry.port), [4599])
  assert.deepEqual(filterPorts(PORTS, { query: 'site' }).map((entry) => entry.port), [4599])
  assert.deepEqual(filterPorts(PORTS, { query: 'chrome', mode: 'all' }).map((entry) => entry.port), [9222])
  assert.equal(filterPorts(PORTS, { query: 'nope' }).length, 0)
})
