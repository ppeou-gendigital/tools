import { spawn } from 'node:child_process'
import { createWriteStream, existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { stripVTControlCharacters } from 'node:util'
import { assertArgv, validateParams } from './validate.mjs'

const MAX_LINES = 1000
const KEEP_JOBS = 50
const FLUSH_MS = 80
const KILL_GRACE_MS = 5000

function lineSplitter(onLine) {
  let buffer = ''

  return {
    push(chunk) {
      buffer += chunk
      let index = buffer.indexOf('\n')
      while (index !== -1) {
        onLine(buffer.slice(0, index))
        buffer = buffer.slice(index + 1)
        index = buffer.indexOf('\n')
      }
      // A program that never emits a newline must not grow the buffer forever.
      if (buffer.length > 8192) {
        onLine(buffer)
        buffer = ''
      }
    },
    flush() {
      if (buffer) {
        onLine(buffer)
        buffer = ''
      }
    },
  }
}

export class HttpError extends Error {
  constructor(status, message, details) {
    super(message)
    this.status = status
    this.details = details
  }
}

export function createJobRunner({ logDir, env, cwd: defaultCwd }) {
  mkdirSync(logDir, { recursive: true })

  const jobs = new Map()
  const order = []
  const runningByAction = new Map()

  function serialise(job, limit = MAX_LINES) {
    const lines =
      limit <= 0 ? [] : job.lines.length > limit ? job.lines.slice(-limit) : job.lines
    return {
      id: job.id,
      actionId: job.actionId,
      label: job.label,
      status: job.status,
      startedAt: job.startedAt,
      endedAt: job.endedAt,
      durationMs: (job.endedAt ?? Date.now()) - job.startedAt,
      exitCode: job.exitCode,
      signal: job.signal,
      params: job.params,
      argv: job.argv,
      error: job.error,
      lines,
      truncated: job.truncated || (limit > 0 && job.lines.length > limit),
    }
  }

  function emit(job, event) {
    for (const res of job.subs) {
      try {
        res.write(`data: ${JSON.stringify(event)}\n\n`)
      } catch {
        job.subs.delete(res)
      }
    }
  }

  function scheduleFlush(job) {
    if (job.flushTimer) return
    job.flushTimer = setTimeout(() => {
      job.flushTimer = null
      if (job.pending.length === 0) return
      const lines = job.pending
      job.pending = []
      emit(job, { type: 'lines', lines })
    }, FLUSH_MS)
  }

  function appendLine(job, raw) {
    const line = stripVTControlCharacters(String(raw)).replace(/\s+$/, '')
    if (!line.trim()) return

    job.lines.push(line)
    if (job.lines.length > MAX_LINES) {
      job.lines.splice(0, job.lines.length - MAX_LINES)
      job.truncated = true
    }

    job.log?.write(`${line}\n`)
    job.pending.push(line)
    if (job.pending.length >= 200) {
      if (job.flushTimer) {
        clearTimeout(job.flushTimer)
        job.flushTimer = null
      }
      const lines = job.pending
      job.pending = []
      emit(job, { type: 'lines', lines })
    } else {
      scheduleFlush(job)
    }
  }

  function finish(job, code, signal) {
    if (job.endedAt) return
    job.exitCode = code
    job.signal = signal
    job.endedAt = Date.now()
    job.status =
      job.cancelReason === 'timeout'
        ? 'failed'
        : job.cancelReason
          ? 'cancelled'
          : code === 0
            ? 'succeeded'
            : 'failed'
    if (job.cancelReason === 'timeout') job.error = 'Timed out'
    if (job.timeout) {
      clearTimeout(job.timeout)
      job.timeout = null
    }
    job.log?.end()
    runningByAction.delete(job.actionId)
    if (job.flushTimer) {
      clearTimeout(job.flushTimer)
      job.flushTimer = null
    }
    if (job.pending.length > 0) {
      emit(job, { type: 'lines', lines: job.pending })
      job.pending = []
    }
    emit(job, {
      type: 'status',
      status: job.status,
      exitCode: job.exitCode,
      signal: job.signal,
      endedAt: job.endedAt,
      error: job.error,
    })
  }

  function run(action, input) {
    if (runningByAction.has(action.id)) {
      throw new HttpError(409, `${action.label} is already running`)
    }

    const { values, errors, ok } = validateParams(action.params, input ?? {})
    if (!ok) throw new HttpError(400, 'Some parameters are invalid', { errors })

    const argv = assertArgv([action.bin, ...action.args(values)])
    const cwd = action.cwd ?? defaultCwd
    if (!existsSync(cwd)) throw new HttpError(400, `Working directory does not exist: ${cwd}`)

    const id = `${action.id}-${Date.now().toString(36)}`
    const job = {
      id,
      actionId: action.id,
      label: action.label,
      status: 'running',
      startedAt: Date.now(),
      endedAt: null,
      exitCode: null,
      signal: null,
      params: values,
      argv,
      lines: [],
      pending: [],
      truncated: false,
      subs: new Set(),
      flushTimer: null,
      cancelReason: null,
      child: null,
      log: createWriteStream(join(logDir, `${id}.log`), { flags: 'a' }),
      error: null,
    }

    // A full disk must not take the whole server down.
    job.log.on('error', () => {})
    job.log.write(`# ${new Date(job.startedAt).toISOString()} ${action.label}\n# ${argv.join(' ')}\n`)

    const child = spawn(argv[0], argv.slice(1), {
      cwd,
      env: { ...env, ...(action.env ?? {}) },
      detached: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    })

    job.child = child
    jobs.set(id, job)
    order.unshift(id)
    runningByAction.set(action.id, id)

    const stdout = lineSplitter((line) => appendLine(job, line))
    const stderr = lineSplitter((line) => appendLine(job, line))

    child.stdout.setEncoding('utf8')
    child.stderr.setEncoding('utf8')
    child.stdout.on('data', (chunk) => stdout.push(chunk))
    child.stderr.on('data', (chunk) => stderr.push(chunk))

    child.on('error', (error) => {
      appendLine(job, `spawn failed: ${error.message}`)
      stdout.flush()
      stderr.flush()
      finish(job, -1, null)
    })

    child.on('close', (code, signal) => {
      stdout.flush()
      stderr.flush()
      finish(job, code, signal)
      while (order.length > KEEP_JOBS) {
        const stale = order.pop()
        if (stale && stale !== id) jobs.delete(stale)
      }
    })

    if (action.timeoutMs) {
      job.timeout = setTimeout(() => cancel(job, 'timeout'), action.timeoutMs)
    }

    return job
  }

  function cancel(job, reason = 'cancelled') {
    if (!job || job.status !== 'running' || !job.child) return false
    if (job.cancelReason) return true
    job.cancelReason = reason

    try {
      process.kill(-job.child.pid, 'SIGTERM')
    } catch {
      try {
        job.child.kill('SIGTERM')
      } catch {
        // already gone
      }
    }

    setTimeout(() => {
      if (job.status !== 'running' || !job.child) return
      try {
        process.kill(-job.child.pid, 'SIGKILL')
      } catch {
        try {
          job.child.kill('SIGKILL')
        } catch {
          // already gone
        }
      }
    }, KILL_GRACE_MS).unref?.()

    return true
  }

  function get(id, limit) {
    const job = jobs.get(id)
    return job ? serialise(job, limit) : null
  }

  function cancelById(id) {
    return cancel(jobs.get(id), 'cancelled')
  }

  function list(limit = 20) {
    return order.slice(0, limit).map((id) => serialise(jobs.get(id), 0))
  }

  function subscribe(id, res) {
    const job = jobs.get(id)
    if (!job) return null
    job.subs.add(res)
    return () => job.subs.delete(res)
  }

  return { run, cancel, cancelById, get, list, subscribe }
}
