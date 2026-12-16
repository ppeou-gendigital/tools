import { spawn } from 'node:child_process'
import { appendFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { parseEtime } from './probe.mjs'
import { HttpError } from './jobs.mjs'

const CACHE_MS = 3000
const LAUNCH_WAIT_MS = 10_000
const QUIT_WAIT_MS = 15_000
const POLL_MS = 250

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function exec(bin, args) {
  return new Promise((resolve) => {
    let child
    try {
      child = spawn(bin, args, { stdio: ['ignore', 'pipe', 'pipe'] })
    } catch (error) {
      resolve({ code: -1, out: '', err: error.message })
      return
    }
    let out = ''
    let err = ''
    child.stdout?.on('data', (chunk) => {
      out += chunk
    })
    child.stderr?.on('data', (chunk) => {
      err += chunk
    })
    child.on('error', (error) => resolve({ code: -1, out, err: error.message }))
    child.on('close', (code) => resolve({ code: code ?? -1, out, err }))
  })
}

function lines(text) {
  return String(text ?? '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
}

// Browsers are observed, not owned. A row says "running" because the process
// is really there and because its argv really carries the flag — the only way
// to know a running browser is actually unsafe-mode, not merely started so.
export function createLaunchers({ launchers, env, logDir }) {
  mkdirSync(logDir, { recursive: true })

  const runtime = new Map(
    launchers.map((launcher) => [
      launcher.id,
      { busy: null, lastError: null, cache: null, logPath: join(logDir, `${launcher.id}.launcher.log`) },
    ]),
  )

  function find(launcher) {
    return launchers.find((entry) => entry.id === launcher.id)
  }

  function note(launcher, message) {
    const rt = runtime.get(launcher.id)
    try {
      appendFileSync(rt.logPath, `${new Date().toISOString()} ${message}\n`)
    } catch {
      // logging must never break an action
    }
  }

  async function pidsFor(launcher) {
    const result = await exec('/usr/bin/pgrep', ['-f', launcher.pattern])
    const pids = lines(result.out)
      .map(Number)
      .filter((pid) => Number.isInteger(pid) && pid > 0)
    return pids
  }

  async function commandOf(pid) {
    const result = await exec('/bin/ps', ['-ww', '-o', 'command=', '-p', String(pid)])
    return result.code === 0 ? result.out.trim() : ''
  }

  async function uptimeOf(pid) {
    const result = await exec('/bin/ps', ['-ww', '-o', 'etime=', '-p', String(pid)])
    return result.code === 0 ? parseEtime(result.out) : null
  }

  async function probe(launcher) {
    const rt = runtime.get(launcher.id)
    const pids = await pidsFor(launcher)
    const pid = pids[0] ?? null

    if (pid == null) {
      return {
        state: 'down',
        pid: null,
        since: null,
        flagged: false,
      }
    }

    const [command, uptime] = await Promise.all([commandOf(pid), uptimeOf(pid)])
    return {
      state: 'up',
      pid,
      since: uptime == null ? null : Date.now() - uptime,
      flagged: command.includes(launcher.flag),
    }
  }

  function publicView(launcher, data) {
    const rt = runtime.get(launcher.id)
    const busy = rt.busy
    return {
      id: launcher.id,
      label: launcher.label,
      category: launcher.category ?? 'Other',
      kind: 'launcher',
      state: busy ?? data.state,
      busy,
      pid: data.pid,
      since: data.since,
      flagged: data.flagged,
      flag: launcher.flag,
      profile: launcher.profile,
      quitNote: launcher.quitNote ?? null,
      relaunchNote: launcher.relaunchNote ?? null,
      argv: launcher.launch.join(' '),
      lastError: rt.lastError,
      logPath: rt.logPath,
    }
  }

  async function one(launcher) {
    const rt = runtime.get(launcher.id)
    if (rt.cache && !rt.busy && Date.now() - rt.cache.at < CACHE_MS) {
      return publicView(launcher, rt.cache.value)
    }
    const value = await probe(launcher)
    rt.cache = { at: Date.now(), value }
    return publicView(launcher, value)
  }

  async function snapshot() {
    return Promise.all(launchers.map((launcher) => one(launcher)))
  }

  async function waitFor(launcher, want, timeoutMs) {
    const deadline = Date.now() + timeoutMs
    while (Date.now() < deadline) {
      const pids = await pidsFor(launcher)
      if (want === 'up' ? pids.length > 0 : pids.length === 0) return true
      await sleep(POLL_MS)
    }
    return false
  }

  async function run(launcher, op) {
    const rt = runtime.get(launcher.id)
    if (rt.busy) throw new HttpError(409, `${launcher.label} is already ${rt.busy}`)

    rt.busy = op === 'quit' ? 'quitting' : op === 'relaunch' ? 'relaunching' : 'launching'
    rt.lastError = null
    rt.cache = null

    try {
      if (op === 'quit' || op === 'relaunch') {
        const pids = await pidsFor(launcher)
        if (pids.length === 0 && op === 'quit') {
          throw new HttpError(409, `${launcher.label} is not running`)
        }
        for (const pid of pids) {
          try {
            process.kill(pid, 'SIGTERM')
          } catch {
            // already gone
          }
        }
        note(launcher, `quit ${pids.join(',') || '(not running)'}`)
        const gone = await waitFor(launcher, 'down', QUIT_WAIT_MS)
        if (!gone) {
          rt.lastError = `${launcher.label} did not quit within ${QUIT_WAIT_MS / 1000}s`
          note(launcher, rt.lastError)
          throw new HttpError(504, rt.lastError)
        }
      }

      if (op === 'launch' || op === 'relaunch') {
        const [bin, ...args] = launcher.launch
        const result = await exec(bin, args)
        if (result.code !== 0) {
          rt.lastError = (result.err || result.out).trim() || `open exited with ${result.code}`
          note(launcher, `launch failed: ${rt.lastError}`)
          throw new HttpError(500, rt.lastError)
        }
        note(launcher, `launch ${launcher.launch.join(' ')}`)
        const up = await waitFor(launcher, 'up', LAUNCH_WAIT_MS)
        if (!up) {
          rt.lastError = `${launcher.label} did not appear within ${LAUNCH_WAIT_MS / 1000}s`
          note(launcher, rt.lastError)
        }
      }
    } finally {
      rt.busy = null
      rt.cache = null
    }

    return await one(launcher)
  }

  return {
    find: (id) => launchers.find((launcher) => launcher.id === id),
    snapshot,
    one,
    launch: (launcher) => run(launcher, 'launch'),
    quit: (launcher) => run(launcher, 'quit'),
    relaunch: (launcher) => run(launcher, 'relaunch'),
  }
}
