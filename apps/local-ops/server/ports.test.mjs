import test from 'node:test'
import assert from 'node:assert/strict'
import {
  bindLabel,
  buildPorts,
  isDevPort,
  listPorts,
  parseCwd,
  parseLsof,
  parsePs,
  splitAddress,
} from './ports.mjs'

const LSOF = `p101
cnode
f20
n127.0.0.1:3000
f21
n[::1]:3000
p202
cGoogle Chrome
f30
n127.0.0.1:9222
p303
cControlCenter
f40
n*:5000
p404
cPython
f50
n*:4599
`

const PS = `  101 node /Users/me/app/server.js
  202 /Applications/Google Chrome.app/Contents/MacOS/Google Chrome --remote-debugging-port=9222
  303 /System/Library/CoreServices/ControlCenter.app/Contents/MacOS/ControlCenter
  404 python3 -m http.server 4599
`

const CWD = `p101
fcwd
n/Users/me/app
p202
fcwd
n/
p303
fcwd
n/
p404
fcwd
n/Users/me/site
`

test('splitAddress keeps the port and unwraps IPv6', () => {
  assert.deepEqual(splitAddress('127.0.0.1:3000'), { host: '127.0.0.1', port: 3000 })
  assert.deepEqual(splitAddress('[::1]:42050'), { host: '::1', port: 42050 })
  assert.deepEqual(splitAddress('*:5000'), { host: '*', port: 5000 })
  assert.equal(splitAddress('nonsense'), null)
  assert.equal(splitAddress('127.0.0.1:0'), null)
})

test('lsof field output becomes one entry per fd', () => {
  const entries = parseLsof(LSOF)
  assert.equal(entries.length, 5)
  assert.deepEqual(entries[0], { pid: 101, command: 'node', host: '127.0.0.1', port: 3000 })
})

test('ps and cwd maps are keyed by pid', () => {
  assert.match(parsePs(PS).get(101), /app\/server\.js/)
  assert.equal(parseCwd(CWD).get(101), '/Users/me/app')
  assert.equal(parseCwd(CWD).get(202), '/')
})

test('bindLabel turns wildcard and loopback into readable values', () => {
  assert.equal(bindLabel('*'), '*')
  assert.equal(bindLabel('0.0.0.0'), '*')
  assert.equal(bindLabel('127.0.0.1'), 'localhost')
  assert.equal(bindLabel('::1'), 'localhost')
  assert.equal(bindLabel('10.10.1.158'), '10.10.1.158')
})

test('dev ports are known runtimes or work under home, never app bundles', () => {
  assert.equal(isDevPort({ command: 'node server.js', dir: '/tmp', home: '/Users/me' }), true)
  assert.equal(isDevPort({ command: 'python3 -m http.server', dir: '/', home: '/Users/me' }), true)
  assert.equal(
    isDevPort({
      command: '/Library/Developer/CommandLineTools/…/Python.app/Contents/MacOS/Python -m http.server',
      dir: '/tmp',
    }),
    true,
  )
  assert.equal(isDevPort({ command: '/Applications/Opera.app/Contents/MacOS/Opera' }), false)
  assert.equal(isDevPort({ command: '/usr/libexec/rapportd', dir: '/' }), false)
})

test('buildPorts dedupes IPv4/IPv6, labels the project, and sorts dev first', () => {
  const ports = buildPorts({ lsof: LSOF, ps: PS, cwd: CWD, home: '/Users/me' })
  assert.equal(ports.length, 4)

  assert.deepEqual(
    ports.map((entry) => [entry.port, entry.process, entry.project, entry.dev]),
    [
      [3000, 'node', 'app', true],
      [4599, 'Python', 'site', true],
      [5000, 'ControlCenter', '', false],
      [9222, 'Google Chrome', '', false],
    ],
  )

  const node = ports.find((entry) => entry.port === 3000)
  assert.equal(node.bind, 'localhost')
  assert.equal(node.url, 'http://localhost:3000')
  assert.equal(node.command, 'node /Users/me/app/server.js')
})

test('listPorts passes the uid and enriches with ps and cwd', async () => {
  const calls = []
  const fakeExec = async (file, args) => {
    calls.push([file, args])
    if (args.includes('-d')) return CWD
    if (args[0] === '-o') return PS
    return LSOF
  }

  const ports = await listPorts({ uid: 502, home: '/Users/me', exec: fakeExec })
  assert.equal(ports.length, 4)
  assert.ok(calls.some(([, args]) => args.includes('502')))
  assert.ok(calls.some(([, args]) => args.includes('101,202,303,404')))
})
