import { spawn } from 'node:child_process'
import { closeSync, existsSync, openSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseEtime, probeHttp, probeTcp } from './probe.mjs'

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const PID_CACHE_MS = 10_000
const UPTIME_CACHE_MS = 20_000

function runCommand(bin, args, options) {
  return new Promise((resolve) => {
    let child
    try {
      child = spawn(bin, args, { ...options, stdio: ['ignore', 'pipe', 'ignore'] })
    } catch {
      resolve({ code: -1, out: '' })
      return
    }
    let out = ''
    child.stdout?.on('data', (chunk) => {
      out += chunk
    })
    child.on('error', () => resolve({ code: -1, out }))
    child.on('close', (code) => resolve({ code: code ?? -1, out }))
  })
}

function alive(pid) {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

// Services are observed, never owned: AEM can be started from Terminal, from a
// previous dashboard run, or by the quickstart scripts, and the dashboard must
// report what is actually true rather than what it remembers doing.
export function createServices({ services, env, logDir }) {
  const runtime = new Map(
    services.map((service) => [
      service.id,
      {
        upSince: null,
        firstOpenAt: null,
        lastError: null,
        pid: null,
        pidAt: 0,
        uptimeMs: null,
        uptimeAt: 0,
        uptimePid: null,
      },
    ]),
  )
  const transitions = new Map()

  async function resolvePid(service) {
    const rt = runtime.get(service.id)
    if (Date.now() - rt.pidAt < PID_CACHE_MS) return rt.pid
    rt.pidAt = Date.now()
    rt.pid = null

    if (service.pidFile) {
      try {
        const pid = Number(readFileSync(service.pidFile, 'utf8').trim())
        if (Number.isInteger(pid) && pid > 0 && alive(pid)) {
          rt.pid = pid
          return pid
        }
      } catch {
        // no pid file, fall through to pgrep
      }
    }

    if (service.processMatch) {
      const { code, out } = await runCommand('pgrep', ['-f', service.processMatch])
      if (code === 0) {
        const pid = Number(out.trim().split('\n')[0])
        if (Number.isInteger(pid) && pid > 0) rt.pid = pid
      }
    }

    return rt.pid
  }

  async function uptimeFor(service, pid) {
    const rt = runtime.get(service.id)
    if (!pid) return null

    if (rt.uptimePid === pid && Date.now() - rt.uptimeAt < UPTIME_CACHE_MS) {
      return rt.uptimeMs === null ? null : rt.uptimeMs + (Date.now() - rt.uptimeAt)
    }

    const { code, out } = await runCommand('ps', ['-o', 'etime=', '-p', String(pid)])
    const parsed = code === 0 ? parseEtime(out) : null
    rt.uptimePid = pid
    rt.uptimeAt = Date.now()
    rt.uptimeMs = parsed
    return parsed
  }

  function spawnLauncher(service, argv) {
    const [bin, ...args] = argv
    if (!existsSync(bin)) throw new Error(`Missing command: ${bin}`)

    const logPath = join(logDir, `${service.id}.launcher.log`)
    const fd = openSync(logPath, 'a')
    try {
      const child = spawn(bin, args, {
        cwd: service.cwd,
        env: { ...env, ...(service.env ?? {}) },
        detached: true,
        stdio: ['ignore', fd, fd],
      })
      child.unref()
    } finally {
      closeSync(fd)
    }
  }

  async function stopProcess(service, { force = false } = {}) {
    const pid = await resolvePid(service)
    const rt = runtime.get(service.id)

    if (!pid && !(await probeTcp({ port: service.port }))) return

    if (force) {
      if (service.processMatch) await runCommand('pkill', ['-KILL', '-f', service.processMatch])
      else if (pid) {
        try {
          process.kill(pid, 'SIGKILL')
        } catch {
          // already gone
        }
      }
      await sleep(1000)
      if (await probeTcp({ port: service.port })) throw new Error('Port still open after SIGKILL')
      return
    }

    if (service.stopCmd) {
      const [bin, ...args] = service.stopCmd
      await runCommand(bin, args, { cwd: service.cwd, env: { ...env, ...(service.env ?? {}) } })
    } else if (service.processMatch) {
      // Matches the launcher and the JVM it forks, which is what Ctrl-C would
      // reach; AEM's shutdown hook does the repository flush.
      await runCommand('pkill', ['-TERM', '-f', service.processMatch])
    } else if (pid) {
      try {
        process.kill(pid, 'SIGTERM')
      } catch {
        // already gone
      }
    }

    const deadline = Date.now() + (service.stopTimeoutMs ?? 120_000)
    while (Date.now() < deadline) {
      if (!(await probeTcp({ port: service.port }))) {
        rt.upSince = null
        return
      }
      await sleep(1500)
    }

    throw new Error(
      `Still running after ${Math.round((service.stopTimeoutMs ?? 120_000) / 1000)}s. ` +
        'AEM flushes its repository on shutdown, so use Force stop only if you accept the risk.',
    )
  }

  async function startProcess(service) {
    const rt = runtime.get(service.id)

    if (await probeTcp({ port: service.port })) {
      const ready = await probeHttp(service.readyUrl)
      if (ready.ok) return { alreadyRunning: true }
      throw new Error(`Port ${service.port} is open but not answering yet`)
    }

    rt.firstOpenAt = Date.now()
    spawnLauncher(service, service.startCmd)

    const deadline = Date.now() + (service.startTimeoutMs ?? 900_000)
    while (Date.now() < deadline) {
      await sleep(2000)
      if (transitions.get(service.id)?.aborted) return {}
      if (!(await probeTcp({ port: service.port }))) continue
      const ready = await probeHttp(service.readyUrl)
      if (ready.ok) {
        rt.upSince = Date.now()
        return {}
      }
    }

    throw new Error(`No answer on ${service.readyUrl} after ${Math.round((service.startTimeoutMs ?? 900_000) / 1000)}s — check the error log`)
  }

  function begin(service, phase, options = {}) {
    if (transitions.has(service.id)) return false

    const entry = { phase, since: Date.now(), aborted: false }
    transitions.set(service.id, entry)
    const rt = runtime.get(service.id)
    rt.lastError = null

    ;(async () => {
      try {
        if (phase === 'stop') {
          await stopProcess(service, options)
        } else if (phase === 'start') {
          await startProcess(service)
        } else {
          entry.phase = 'stop'
          entry.since = Date.now()
          await stopProcess(service)
          entry.phase = 'start'
          entry.since = Date.now()
          await startProcess(service)
        }
      } catch (error) {
        rt.lastError = error.message
      } finally {
        transitions.delete(service.id)
      }
    })()

    return true
  }

  async function describe(service) {
    const rt = runtime.get(service.id)
    const transition = transitions.get(service.id)
    const cwdOk = existsSync(service.cwd)
    const portOpen = await probeTcp({ port: service.port })

    let state
    let ready = null

    if (transition?.phase === 'stop') {
      state = 'stopping'
    } else if (portOpen) {
      rt.firstOpenAt ??= Date.now()
      ready = await probeHttp(service.readyUrl)

      if (ready.ok) {
        state = 'up'
        const pid = await resolvePid(service)
        const uptime = await uptimeFor(service, pid)
        rt.upSince = uptime === null ? (rt.upSince ?? rt.firstOpenAt) : Date.now() - uptime
      } else {
        const startedAt =
          transition?.phase === 'start' ? transition.since : rt.firstOpenAt
        const limit = service.startTimeoutMs ?? 900_000
        state = Date.now() - startedAt > limit ? 'stuck' : 'starting'
      }
    } else {
      rt.firstOpenAt = null
      rt.upSince = null
      state = transition?.phase === 'start' ? 'starting' : 'down'
    }

    const pid = state === 'up' ? await resolvePid(service) : null

    return {
      id: service.id,
      label: service.label,
      category: service.category ?? 'Other',
      kind: 'service',
      port: service.port,
      url: service.url,
      readyUrl: service.readyUrl,
      state,
      busy: transition?.phase ?? null,
      since: state === 'up' ? rt.upSince : (transition?.since ?? rt.firstOpenAt),
      pid,
      cwdOk,
      cwd: service.cwd,
      lastError: rt.lastError,
      errorLog: service.errorLog,
      links: service.links ?? [],
    }
  }

  async function snapshot() {
    return Promise.all(services.map((service) => describe(service)))
  }

  async function logTail(service, lines = 120) {
    if (!service.errorLog || !existsSync(service.errorLog)) return []
    const { code, out } = await runCommand('tail', ['-n', String(lines), service.errorLog])
    if (code !== 0) return []
    return out.split('\n').filter((line, index, all) => line || index < all.length - 1)
  }

  function find(id) {
    return services.find((service) => service.id === id) ?? null
  }

  function abort(id) {
    const entry = transitions.get(id)
    if (entry) entry.aborted = true
  }

  return { snapshot, describe, find, start: (s) => begin(s, 'start'), stop: (s, o) => begin(s, 'stop', o), restart: (s) => begin(s, 'restart'), logTail, abort }
}
