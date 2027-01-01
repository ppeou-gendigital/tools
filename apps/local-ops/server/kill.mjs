import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { basename } from 'node:path'

const run = promisify(execFile)

export const PS = '/bin/ps'
export const PS_TABLE_ARGS = ['-Ao', 'pid=,ppid=,uid=,comm=']

// Anything here owns the session you are sitting in; killing it logs you out of
// the Mac, not just out of an app.
const CRITICAL = new Set(['launchd', 'kernel_task', 'WindowServer', 'loginwindow'])

export class KillError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

async function readPs() {
  const { stdout } = await run(PS, PS_TABLE_ARGS, { timeout: 4000, maxBuffer: 4 * 1024 * 1024 })
  return stdout
}

// `ps -Ao pid=,ppid=,uid=,comm=` — the command path may contain spaces, so only
// the first three columns are split off.
export function parseProcessTable(text) {
  const table = new Map()

  for (const raw of String(text ?? '').split('\n')) {
    const match = raw.match(/^\s*(\d+)\s+(\d+)\s+(\d+)\s+(.+?)\s*$/)
    if (!match) continue
    const pid = Number(match[1])
    table.set(pid, {
      pid,
      ppid: Number(match[2]),
      uid: Number(match[3]),
      command: match[4],
      name: basename(match[4]) || match[4],
    })
  }

  return table
}

// The server and everything above it in the process tree stay alive: killing
// its shell or launchd would take the dashboard down with it.
export function ancestorsOf(table, pid) {
  const chain = new Set()
  let cursor = pid
  while (cursor && table.has(cursor) && chain.size < 64) {
    chain.add(cursor)
    cursor = table.get(cursor).ppid
  }
  return chain
}

function describe(entry) {
  return entry?.name || entry?.command || 'process'
}

export function createKiller({
  uid = process.getuid?.() ?? -1,
  selfPid = process.pid,
  read = readPs,
  kill = process.kill.bind(process),
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  waitMs = 2000,
  graceMs = 150,
  limit = 50,
} = {}) {
  async function killAll(pids) {
    const requested = [...new Set(Array.isArray(pids) ? pids.map(Number) : [])]
    if (requested.length === 0) throw new KillError(400, 'No pids given')
    if (requested.length > limit) throw new KillError(400, `At most ${limit} pids per request`)
    if (requested.some((pid) => !Number.isInteger(pid) || pid <= 0)) {
      throw new KillError(400, 'pids must be positive integers')
    }

    const table = parseProcessTable(await read())
    const ancestors = ancestorsOf(table, selfPid)
    const results = new Map()
    const targets = []

    for (const pid of requested) {
      const entry = table.get(pid)
      const name = describe(entry)

      if (pid <= 1) {
        results.set(pid, { pid, name, ok: false, error: 'system process' })
      } else if (pid === selfPid) {
        results.set(pid, { pid, name, ok: false, error: 'Local Ops server' })
      } else if (ancestors.has(pid)) {
        results.set(pid, { pid, name, ok: false, error: 'Local Ops parent process' })
      } else if (!entry) {
        results.set(pid, { pid, name, ok: false, error: 'no such process' })
      } else if (entry.uid !== uid) {
        results.set(pid, { pid, name, ok: false, error: 'not your process' })
      } else if (CRITICAL.has(entry.name)) {
        results.set(pid, { pid, name, ok: false, error: 'protected system process' })
      } else {
        targets.push(entry)
        results.set(pid, { pid, name, ok: true, escalated: false })
      }
    }

    if (targets.length === 0) return { results: requested.map((pid) => results.get(pid)), ok: false }

    const term = []
    for (const entry of targets) {
      try {
        kill(entry.pid, 'SIGTERM')
        term.push(entry)
      } catch (error) {
        Object.assign(results.get(entry.pid), { ok: false, error: error?.code ?? error.message })
      }
    }

    if (term.length) {
      await sleep(waitMs)
      const afterTerm = parseProcessTable(await read())
      const survivors = term.filter((entry) => afterTerm.has(entry.pid))

      for (const entry of survivors) {
        try {
          kill(entry.pid, 'SIGKILL')
          results.get(entry.pid).escalated = true
        } catch (error) {
          Object.assign(results.get(entry.pid), { ok: false, error: error?.code ?? error.message })
        }
      }

      if (survivors.length) await sleep(graceMs)
      const final = parseProcessTable(await read())
      for (const entry of term) {
        if (final.has(entry.pid) && results.get(entry.pid).ok) {
          Object.assign(results.get(entry.pid), { ok: false, error: 'still running' })
        }
      }
    }

    const ordered = requested.map((pid) => results.get(pid))
    return { results: ordered, ok: ordered.every((entry) => entry.ok) }
  }

  return { kill: killAll }
}
