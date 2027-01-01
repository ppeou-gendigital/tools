import test from 'node:test'
import assert from 'node:assert/strict'
import {
  KillError,
  ancestorsOf,
  createKiller,
  parseProcessTable,
} from './kill.mjs'

// `ps -Ao pid=,ppid=,uid=,comm=` fixture. The command column keeps its spaces,
// and 500 is this fixture's shell while 700 is the dashboard server.
const TABLE = `    1     0    0 /sbin/launchd
  500     1  501 /bin/zsh
  600   500  501 /Applications/Foo.app/Contents/MacOS/Foo
  601   600  501 /Applications/Foo.app/Contents/Frameworks/Foo Helper.app/Contents/MacOS/Foo Helper
  700   500  501 /usr/local/bin/node
  900     1    0 /System/Library/PrivateFrameworks/SkyLight.framework/Resources/WindowServer
`

function fakePs(alive = new Set([600, 601, 700])) {
  return async () => {
    const rows = TABLE.split('\n').filter((line) => {
      const match = line.match(/^\s*(\d+)/)
      return match && alive.has(Number(match[1]))
    })
    return rows.join('\n')
  }
}

test('the process table keeps command paths with spaces', () => {
  const table = parseProcessTable(TABLE)
  assert.equal(table.size, 6)
  assert.deepEqual(table.get(601), {
    pid: 601,
    ppid: 600,
    uid: 501,
    command:
      '/Applications/Foo.app/Contents/Frameworks/Foo Helper.app/Contents/MacOS/Foo Helper',
    name: 'Foo Helper',
  })
  assert.deepEqual([...ancestorsOf(table, 700)], [700, 500, 1])
  assert.deepEqual([...ancestorsOf(table, 600)], [600, 500, 1])
})

test('guard rails reject system, self, ancestor, missing, and foreign pids', async () => {
  const killer = createKiller({
    uid: 501,
    selfPid: 700,
    read: async () => TABLE,
    kill: () => {},
    sleep: async () => {},
  })

  const outcome = await killer.kill([1, 700, 500, 999, 900])
  assert.equal(outcome.ok, false)

  const byPid = new Map(outcome.results.map((row) => [row.pid, row]))
  assert.equal(byPid.get(1).error, 'system process')
  assert.equal(byPid.get(700).error, 'Local Ops server')
  assert.equal(byPid.get(500).error, 'Local Ops parent process')
  assert.equal(byPid.get(999).error, 'no such process')
  assert.equal(byPid.get(900).error, 'not your process')
  assert.equal(outcome.results.some((row) => row.ok), false)
})

test('critical names are refused when they are owned by the same user', async () => {
  const killer = createKiller({
    uid: 0,
    selfPid: 700,
    read: async () => '    1     0    0 /sbin/launchd\n  900     1    0 /usr/sbin/WindowServer\n',
    kill: () => {},
    sleep: async () => {},
  })

  const outcome = await killer.kill([900])
  assert.equal(outcome.results[0].error, 'protected system process')
})

test('a graceful exit needs only SIGTERM', async () => {
  const alive = new Set([600, 601])
  const kills = []
  const killer = createKiller({
    uid: 501,
    selfPid: 700,
    read: fakePs(alive),
    kill: (pid, signal) => {
      kills.push(`${pid}:${signal}`)
      alive.delete(pid)
    },
    sleep: async () => {},
  })

  const outcome = await killer.kill([600, 601])
  assert.equal(outcome.ok, true)
  assert.deepEqual(kills, ['600:SIGTERM', '601:SIGTERM'])
  assert.equal(outcome.results.every((row) => row.ok && !row.escalated), true)
})

test('a process that ignores SIGTERM is escalated to SIGKILL', async () => {
  const alive = new Set([600])
  const kills = []
  const killer = createKiller({
    uid: 501,
    selfPid: 700,
    read: fakePs(alive),
    kill: (pid, signal) => {
      kills.push(`${pid}:${signal}`)
      if (signal === 'SIGKILL') alive.delete(pid)
    },
    sleep: async () => {},
  })

  const outcome = await killer.kill([600])
  assert.equal(outcome.ok, true)
  assert.equal(outcome.results[0].escalated, true)
  assert.deepEqual(kills, ['600:SIGTERM', '600:SIGKILL'])
})

test('bad requests are rejected before any process is touched', async () => {
  let touched = 0
  const killer = createKiller({
    uid: 501,
    selfPid: 700,
    read: fakePs(),
    kill: () => {
      touched += 1
    },
    sleep: async () => {},
    limit: 50,
  })

  await assert.rejects(() => killer.kill([]), (error) => error instanceof KillError && error.status === 400)
  await assert.rejects(
    () => killer.kill(Array.from({ length: 51 }, (_, index) => 1000 + index)),
    (error) => error instanceof KillError && error.status === 400,
  )
  await assert.rejects(() => killer.kill([600.5]), (error) => error.status === 400)
  await assert.rejects(() => killer.kill([0]), (error) => error.status === 400)
  assert.equal(touched, 0)
})

test('one unknown pid does not stop the valid ones', async () => {
  const alive = new Set([600])
  const killer = createKiller({
    uid: 501,
    selfPid: 700,
    read: fakePs(alive),
    kill: (pid) => alive.delete(pid),
    sleep: async () => {},
  })

  const outcome = await killer.kill([600, 999])
  assert.equal(outcome.ok, false)
  assert.equal(outcome.results.find((row) => row.pid === 600).ok, true)
  assert.equal(outcome.results.find((row) => row.pid === 999).ok, false)
})
