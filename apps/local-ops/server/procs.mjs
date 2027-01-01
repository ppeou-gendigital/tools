import { basename } from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const run = promisify(execFile)

// Absolute paths because a LaunchAgent starts with a minimal PATH.
export const PS = '/bin/ps'
export const PS_ARGS = ['-Ao', 'pid=,rss=,pcpu=,comm=']

async function execText(file, args) {
  const { stdout } = await run(file, args, { timeout: 4000, maxBuffer: 4 * 1024 * 1024 })
  return stdout
}

// `ps -Ao pid=,rss=,pcpu=,comm=` gives three numbers then a path that may
// contain spaces ("Google Chrome Helper (Renderer)"), so only the first three
// fields are split off. RSS arrives in kilobytes.
export function parseProcList(text) {
  const rows = []

  for (const raw of String(text ?? '').split('\n')) {
    const match = raw.match(/^\s*(\d+)\s+(\d+)\s+([\d.]+)\s+(.+?)\s*$/)
    if (!match) continue

    const pid = Number(match[1])
    const rss = Number(match[2]) * 1024
    const cpu = Number(match[3])
    const path = match[4]
    if (!Number.isFinite(rss) || !Number.isFinite(cpu) || !path) continue

    rows.push({ pid, rss, cpu, path })
  }

  return rows
}

const INSTALLED_APP = /\/Applications\/([^/]+)\.app(\/|$)/
const APP_BUNDLE = /([^/]+)\.app\/Contents\//

// A helper's own name is noise; the app it belongs to is the interesting row.
// Anything that is not inside an .app bundle keeps its executable name, which
// is what makes "WindowServer" and "node" readable.
export function appNameOf(path) {
  const text = String(path ?? '')
  const installed = text.match(INSTALLED_APP)
  if (installed) return installed[1]

  const bundle = text.match(APP_BUNDLE)
  if (bundle) return bundle[1]

  return basename(text).replace(/\.app$/, '') || 'unknown'
}

// Helpers share a name with their app, so Chrome's forty renderers collapse
// into one row. The largest helper stands in for the group's pid and path.
export function groupApps(rows) {
  const groups = new Map()

  for (const row of rows ?? []) {
    const name = appNameOf(row.path)
    const key = name.toLowerCase()
    let group = groups.get(key)
    if (!group) {
      group = {
        name,
        rss: 0,
        cpu: 0,
        count: 0,
        pid: row.pid,
        path: row.path,
        pids: [],
        mainRss: -1,
      }
      groups.set(key, group)
    }

    group.rss += row.rss
    group.cpu += row.cpu
    group.count += 1
    group.pids.push(row.pid)
    if (row.rss > group.mainRss) {
      group.mainRss = row.rss
      group.pid = row.pid
      group.path = row.path
    }
  }

  return [...groups.values()].map(({ mainRss, ...group }) => ({
    ...group,
    cpu: roundCpu(group.cpu),
  }))
}

function roundCpu(value) {
  return Math.round((Number(value) || 0) * 10) / 10
}

// Largest first, name as the tie-break so equal rows do not shuffle between
// polls, and only the rows the page shows.
export function topBy(entries, key, limit = 10) {
  return [...(entries ?? [])]
    .sort((a, b) => (b[key] ?? 0) - (a[key] ?? 0) || a.name.localeCompare(b.name))
    .slice(0, limit)
}

export function buildProcesses({ ps = '', limit = 10 } = {}) {
  const rows = parseProcList(ps).filter((row) => basename(row.path) !== 'ps')
  const procs = rows.map((row) => ({
    ...row,
    name: basename(row.path) || 'unknown',
    cpu: roundCpu(row.cpu),
  }))
  const apps = groupApps(procs)

  return {
    apps: { memory: topBy(apps, 'rss', limit), cpu: topBy(apps, 'cpu', limit) },
    procs: { memory: topBy(procs, 'rss', limit), cpu: topBy(procs, 'cpu', limit) },
    total: {
      count: procs.length,
      rss: procs.reduce((sum, row) => sum + row.rss, 0),
      cpu: roundCpu(procs.reduce((sum, row) => sum + row.cpu, 0)),
    },
  }
}

export async function listProcesses({ exec = execText } = {}) {
  return buildProcesses({ ps: await exec(PS, PS_ARGS) })
}
