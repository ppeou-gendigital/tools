import net from 'node:net'

// Liveness: can we open a TCP connection? Cheap enough to poll every couple of
// seconds, unlike shelling out to lsof.
export function probeTcp({ host = '127.0.0.1', port, timeoutMs = 700 }) {
  return new Promise((resolve) => {
    const socket = net.connect({ host, port })
    let settled = false

    const finish = (open) => {
      if (settled) return
      settled = true
      socket.destroy()
      resolve(open)
    }

    socket.setTimeout(timeoutMs)
    socket.once('connect', () => finish(true))
    socket.once('timeout', () => finish(false))
    socket.once('error', () => finish(false))
  })
}

// Readiness: AEM answers its login page long before every bundle is active, so
// a 2xx/3xx here means "serving", not "fully warm".
export async function probeHttp(url, timeoutMs = 2500) {
  if (!url) return { ok: false, status: 0 }
  try {
    const response = await fetch(url, {
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
      headers: { 'user-agent': 'local-ops/0.1' },
    })
    return { ok: response.status >= 200 && response.status < 400, status: response.status }
  } catch (error) {
    return { ok: false, status: 0, error: error?.name ?? 'Error' }
  }
}

export function parseEtime(text) {
  const value = String(text ?? '').trim()
  if (!value) return null

  let days = 0
  let rest = value
  const dash = value.indexOf('-')
  if (dash !== -1) {
    days = Number(value.slice(0, dash))
    rest = value.slice(dash + 1)
  }

  const parts = rest.split(':').map(Number)
  if (parts.length === 0 || parts.some((part) => !Number.isFinite(part))) return null

  let hours = 0
  let minutes = 0
  let seconds = 0

  if (parts.length === 3) [hours, minutes, seconds] = parts
  else if (parts.length === 2) [minutes, seconds] = parts
  else [seconds] = parts

  return ((days * 24 + hours) * 60 + minutes) * 60_000 + seconds * 1000
}
