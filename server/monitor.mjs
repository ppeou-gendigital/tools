import { createSystemMonitor } from './system.mjs'
import { createStorageMonitor } from './storage.mjs'
import { listPorts } from './ports.mjs'
import { listProcesses } from './procs.mjs'

const TTL_MS = 2000

// Each section is a separate probe with its own cache, so a Ports refresh does
// not resample CPU and a System refresh does not run lsof. `fresh` skips the
// short cache: a button press should always do work, while simultaneous
// requests from two windows still share one collection.
export function createMonitor({
  system = createSystemMonitor(),
  storage = createStorageMonitor(),
  ports = () => listPorts().catch(() => []),
  processes = listProcesses,
  serverPid = process.pid,
  ttlMs = TTL_MS,
  now = Date.now,
} = {}) {
  const slices = {
    system: { cache: null, inflight: null },
    storage: { cache: null, inflight: null },
    processes: { cache: null, inflight: null },
    ports: { cache: null, inflight: null },
  }

  async function collect(name, { fresh = false } = {}) {
    if (name === 'system') {
      const systemSnapshot = await system.current()
      return { at: systemSnapshot.at, serverPid, system: systemSnapshot }
    }

    if (name === 'storage') {
      const reading = await storage.current({ fresh })
      return { at: reading.at, serverPid, storage: reading.storage }
    }

    if (name === 'processes') {
      return { at: now(), serverPid, processes: await processes() }
    }

    const list = await ports()
    return {
      at: now(),
      serverPid,
      ports: list,
      counts: { ports: list.length, dev: list.filter((entry) => entry.dev).length },
    }
  }

  async function read(name, { fresh = false } = {}) {
    const slice = slices[name]
    if (!slice) throw new Error(`Unknown monitor section: ${name}`)
    if (!fresh && slice.cache && now() - slice.cache.at < ttlMs) return slice.cache
    if (!slice.inflight) {
      slice.inflight = collect(name, { fresh })
        .then((next) => {
          slice.cache = next
          return next
        })
        .finally(() => {
          slice.inflight = null
        })
    }
    return slice.inflight
  }

  return {
    system: (options) => read('system', options),
    storage: (options) => read('storage', options),
    processes: (options) => read('processes', options),
    ports: (options) => read('ports', options),
    async snapshot({ fresh = false } = {}) {
      const [systemPart, storagePart, processesPart, portsPart] = await Promise.all([
        read('system', { fresh }),
        read('storage', { fresh }),
        read('processes', { fresh }),
        read('ports', { fresh }),
      ])
      return {
        at: now(),
        serverPid,
        system: systemPart.system,
        storage: storagePart.storage,
        processes: processesPart.processes,
        ports: portsPart.ports,
        counts: portsPart.counts,
      }
    },
  }
}
