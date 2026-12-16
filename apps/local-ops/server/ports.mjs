import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { basename } from 'node:path'
import { homedir } from 'node:os'

const run = promisify(execFile)

// Absolute paths because a LaunchAgent starts with a minimal PATH.
export const LSOF = '/usr/sbin/lsof'
export const PS = '/bin/ps'

// lsof exits non-zero when a filter matches nothing, but its stdout is still
// what we want empty rather than an error.
async function execText(file, args) {
  try {
    const { stdout } = await run(file, args, { timeout: 4000, maxBuffer: 4 * 1024 * 1024 })
    return stdout
  } catch (error) {
    if (typeof error?.stdout === 'string') return error.stdout
    if (error?.code === 1) return ''
    throw error
  }
}

// `lsof -Fpcn` prints one field per line: p<pid>, c<command>, f<fd>, n<address>.
// Because the command passes -iTCP -sTCP:LISTEN, every n record is a listener.
export function parseLsof(text) {
  const entries = []
  let pid = null
  let command = ''

  for (const raw of String(text ?? '').split('\n')) {
    const line = raw.trim()
    if (!line) continue
    const tag = line[0]
    const value = line.slice(1)

    if (tag === 'p') {
      pid = Number(value)
      command = ''
    } else if (tag === 'c') {
      command = value
    } else if (tag === 'n' && Number.isInteger(pid)) {
      const address = splitAddress(value)
      if (!address) continue
      entries.push({ pid, command, ...address })
    }
  }

  return entries
}

// "127.0.0.1:3000", "*:5000", "[::1]:42050"
export function splitAddress(value) {
  const text = String(value ?? '')
  const index = text.lastIndexOf(':')
  if (index === -1) return null
  let host = text.slice(0, index)
  const port = Number(text.slice(index + 1))
  if (!Number.isInteger(port) || port <= 0 || port > 65535) return null
  if (host.startsWith('[') && host.endsWith(']')) host = host.slice(1, -1)
  return { host: host || '*', port }
}

// Only the address column matters; a listener on * or loopback is reachable at
// localhost, which is the only place this dashboard opens anyway.
export function bindLabel(host) {
  if (!host || host === '*' || host === '0.0.0.0' || host === '::') return '*'
  if (host === '127.0.0.1' || host === '::1' || host === 'localhost') return 'localhost'
  return host
}

// `ps -o pid=,command=` lines start with the pid, then the full argv.
export function parsePs(text) {
  const map = new Map()
  for (const raw of String(text ?? '').split('\n')) {
    const match = raw.match(/^\s*(\d+)\s+(.*)$/)
    if (match) map.set(Number(match[1]), match[2].trim())
  }
  return map
}

// `lsof -d cwd -Fpn` prints p<pid>, f<cwd>, n<path>.
export function parseCwd(text) {
  const map = new Map()
  let pid = null
  for (const raw of String(text ?? '').split('\n')) {
    const line = raw.trim()
    if (!line) continue
    if (line[0] === 'p') pid = Number(line.slice(1))
    else if (line[0] === 'n' && Number.isInteger(pid)) map.set(pid, line.slice(1))
  }
  return map
}

const APP_BUNDLE = /\.app\/Contents\//
const DEV_RUNTIME =
  /^(node|nodejs|npm|npx|yarn|pnpm|bun|deno|vite|next|nuxt|python[0-9.]*|ruby|java|go|php|uvicorn|gunicorn|flask|rails|puma|dotnet|cargo|air|elixir|mix|tsx|ts-node)\b/i

export function runtimeName(command) {
  const first = String(command ?? '').trim().split(/\s+/)[0] ?? ''
  return basename(first)
}

// Two honest signals: a known dev runtime, or a working directory under the
// user's home. A runtime check comes first because Command Line Tools wraps
// Python in Python.app; everything else inside an .app bundle is an
// application, not a dev server, even if it lives under home.
export function isDevPort({ command = '', process = '', dir = '', home = homedir() } = {}) {
  const name = runtimeName(command) || process
  if (DEV_RUNTIME.test(name)) return true
  if (APP_BUNDLE.test(command)) return false
  return Boolean(dir && dir !== home && dir.startsWith(`${home}/`))
}

function projectName(dir, home) {
  if (!dir || dir === '/' || dir === home) return ''
  const name = basename(dir)
  return name === '/' ? '' : name
}

export function buildPorts({ lsof, ps = '', cwd = '', home = homedir() } = {}) {
  const commands = parsePs(ps)
  const cwds = parseCwd(cwd)
  const seen = new Set()
  const ports = []

  for (const entry of parseLsof(lsof)) {
    const key = `${entry.pid}:${entry.port}`
    if (seen.has(key)) continue
    seen.add(key)

    const command = commands.get(entry.pid) ?? ''
    const dir = cwds.get(entry.pid) ?? ''
    const process = entry.command || runtimeName(command) || 'unknown'

    ports.push({
      port: entry.port,
      bind: bindLabel(entry.host),
      host: entry.host,
      pid: entry.pid,
      process,
      command,
      dir,
      project: projectName(dir, home),
      dev: isDevPort({ command, process, dir, home }),
      url: `http://localhost:${entry.port}`,
    })
  }

  // Dev listeners first, then by port, so the useful rows are at the top of
  // both the board's default filter and the All list.
  ports.sort((a, b) => Number(b.dev) - Number(a.dev) || a.port - b.port)
  return ports
}

export async function listPorts({ uid = process.getuid?.() ?? 0, home = homedir(), exec = execText } = {}) {
  const lsof = await exec(LSOF, ['-nP', '-a', '-u', String(uid), '-iTCP', '-sTCP:LISTEN', '-Fpcn'])
  const entries = parseLsof(lsof)
  if (!entries.length) return []

  const pidArg = [...new Set(entries.map((entry) => entry.pid))].join(',')
  const [ps, cwd] = await Promise.all([
    exec(PS, ['-o', 'pid=,command=', '-p', pidArg]),
    exec(LSOF, ['-nP', '-a', '-p', pidArg, '-d', 'cwd', '-Fpn']),
  ])

  return buildPorts({ lsof, ps, cwd, home })
}
