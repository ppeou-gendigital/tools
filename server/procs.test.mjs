import test from 'node:test'
import assert from 'node:assert/strict'
import {
  appNameOf,
  buildProcesses,
  groupApps,
  parseProcList,
  topBy,
} from './procs.mjs'

// `ps -Ao pid=,rss=,pcpu=,comm=` fixture: rss is in kilobytes.
const PS = `  442  500000 20.01 /System/Library/PrivateFrameworks/SkyLight.framework/Resources/WindowServer
10732  800000  5.00 /Applications/Google Chrome.app/Contents/MacOS/Google Chrome
10999  400000  2.50 /Applications/Google Chrome.app/Contents/Frameworks/Google Chrome Framework.framework/Versions/1/Helpers/Google Chrome Helper (Renderer).app/Contents/MacOS/Google Chrome Helper (Renderer)
12345  600000  1.00 /Applications/Figma.app/Contents/MacOS/Figma
  777  300000 12.34 /usr/local/bin/node
  888    4000  0.00 /bin/ps
`
const KB = 1024

test('ps rows keep paths with spaces and convert rss to bytes', () => {
  const rows = parseProcList(PS)
  assert.equal(rows.length, 6)
  assert.deepEqual(rows[1], {
    pid: 10732,
    rss: 800000 * KB,
    cpu: 5,
    path: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  })
  assert.equal(rows[2].path.endsWith('Google Chrome Helper (Renderer)'), true)
  assert.equal(rows[0].cpu, 20.01)
})

test('malformed ps lines are skipped instead of crashing', () => {
  const rows = parseProcList('  PID RSS %CPU COMMAND\n\nnot a row\n  12  34  1.5 /usr/bin/foo\n')
  assert.deepEqual(rows, [{ pid: 12, rss: 34 * KB, cpu: 1.5, path: '/usr/bin/foo' }])
  assert.deepEqual(parseProcList(''), [])
})

test('an app name comes from the bundle, not from the helper', () => {
  assert.equal(
    appNameOf(
      '/Applications/Google Chrome.app/Contents/Frameworks/Google Chrome Framework.framework/Versions/1/Helpers/Google Chrome Helper (Renderer).app/Contents/MacOS/Google Chrome Helper (Renderer)',
    ),
    'Google Chrome',
  )
  assert.equal(appNameOf('/Applications/Figma.app/Contents/MacOS/Figma'), 'Figma')
  assert.equal(appNameOf('/Users/me/Apps/Scratch.app/Contents/MacOS/Scratch'), 'Scratch')
  assert.equal(
    appNameOf('/System/Library/PrivateFrameworks/SkyLight.framework/Resources/WindowServer'),
    'WindowServer',
  )
  assert.equal(appNameOf('/usr/sbin/syslogd'), 'syslogd')
})

test('helpers are summed into one app row and the largest keeps the pid', () => {
  const apps = groupApps(parseProcList(PS))
  const chrome = apps.find((app) => app.name === 'Google Chrome')
  assert.equal(chrome.count, 2)
  assert.equal(chrome.rss, 1200000 * KB)
  assert.equal(chrome.cpu, 7.5)
  assert.equal(chrome.pid, 10732)
  assert.deepEqual(chrome.pids, [10732, 10999])
  assert.equal(apps.length, 5)
})

test('ranking is largest first, limited, and stable on ties', () => {
  const rows = parseProcList(PS)
  const procs = rows.map((row) => ({ ...row, name: row.path.split('/').pop() }))
  const memory = topBy(procs, 'rss', 3)
  assert.deepEqual(memory.map((row) => row.pid), [10732, 12345, 442])

  const tied = [
    { name: 'beta', cpu: 5 },
    { name: 'alpha', cpu: 5 },
    { name: 'gamma', cpu: 9 },
  ]
  assert.deepEqual(topBy(tied, 'cpu').map((row) => row.name), ['gamma', 'alpha', 'beta'])
})

test('a snapshot carries memory and cpu lists for apps and processes', () => {
  const snapshot = buildProcesses({ ps: PS })
  assert.deepEqual(snapshot.apps.memory.map((app) => app.name), [
    'Google Chrome',
    'Figma',
    'WindowServer',
    'node',
  ])
  assert.deepEqual(snapshot.apps.cpu.map((app) => app.name), [
    'WindowServer',
    'node',
    'Google Chrome',
    'Figma',
  ])
  assert.deepEqual(snapshot.procs.memory.map((row) => row.pid), [10732, 12345, 442, 10999, 777])
  assert.equal(snapshot.procs.cpu[0].name, 'WindowServer')
  assert.equal(snapshot.procs.cpu[0].cpu, 20)
})

test('the ps process itself is left out and totals cover the rest', () => {
  const snapshot = buildProcesses({ ps: PS })
  assert.equal(snapshot.total.count, 5)
  assert.equal(snapshot.total.rss, 2600000 * KB)
  assert.ok(Math.abs(snapshot.total.cpu - 40.8) < 0.01)
  assert.equal(snapshot.procs.memory.some((row) => row.pid === 888), false)
  assert.deepEqual(buildProcesses({ ps: '' }), {
    apps: { memory: [], cpu: [] },
    procs: { memory: [], cpu: [] },
    total: { count: 0, rss: 0, cpu: 0 },
  })
})
