let worker = null
let sequence = 0
const pending = new Map()

function getWorker() {
  if (worker) return worker
  worker = new Worker(new URL('../../../workers/tools.worker.js', import.meta.url), { type: 'module' })
  worker.onmessage = (event) => {
    const entry = pending.get(event.data?.id)
    if (!entry) return
    pending.delete(event.data.id)
    if (event.data.ok) entry.resolve(event.data)
    else entry.reject(new Error(event.data.error ?? 'The tool failed'))
  }
  worker.onerror = (event) => {
    const error = new Error(event.message || 'The tools worker crashed')
    for (const entry of pending.values()) entry.reject(error)
    pending.clear()
    worker?.terminate()
    worker = null
  }
  return worker
}

export function runTool(payload) {
  return new Promise((resolve, reject) => {
    const id = (sequence += 1)
    pending.set(id, { resolve, reject })
    getWorker().postMessage({ id, ...payload })
  })
}
