// Service worker registration for the installed web build. Only index.html
// references this module; the extension never does.
//
// Updates are automatic: the worker is checked on load, focus, reconnect and a
// timer. A waiting version is activated with SKIP_WAITING and the page reloads
// once it takes control. Registration uses `updateViaCache: 'none'` so sw.js is
// always re-read.

const BASE = import.meta.env.BASE_URL
const SCOPE = new URL(BASE, location.origin).href
const SW_URL = new URL('sw.js', new URL(BASE, location.origin)).href
const CHECK_INTERVAL = 60_000

let registration = null
let watching = false
let applying = false

async function retireAncestorWorkers() {
  if (!('serviceWorker' in navigator)) return
  const registrations = await navigator.serviceWorker.getRegistrations()
  for (const entry of registrations) {
    if (entry.scope === SCOPE) continue
    if (!SCOPE.startsWith(entry.scope)) continue
    await entry.unregister()
    for (const key of await caches.keys()) await caches.delete(key)
  }
}

function activateWaiting() {
  if (applying) return
  applying = true
  const waiting = registration?.waiting
  if (!waiting) {
    window.location.reload()
    return
  }
  waiting.postMessage({ type: 'SKIP_WAITING' })
}

function announce() {
  if (applying) return
  window.dispatchEvent(new CustomEvent('favoritos:update-ready'))
  activateWaiting()
}

function watchWorkers() {
  if (!registration || watching) return
  watching = true
  registration.addEventListener('updatefound', () => {
    const worker = registration.installing
    worker?.addEventListener('statechange', () => {
      if (worker.state === 'installed' && navigator.serviceWorker.controller) announce()
    })
  })
  if (registration.waiting && navigator.serviceWorker.controller) announce()
}

async function ensureRegistration() {
  if (registration) return registration
  registration = await navigator.serviceWorker.getRegistration(SCOPE)
  if (!registration) {
    registration = await navigator.serviceWorker.register(SW_URL, {
      scope: BASE,
      updateViaCache: 'none',
    })
  }
  watchWorkers()
  return registration
}

async function checkForUpdate() {
  if (applying || !navigator.onLine) return
  const reg = await ensureRegistration()
  if (!reg) return
  try {
    await reg.update()
  } catch {
    return
  }
  const installing = reg.installing
  installing?.addEventListener('statechange', () => {
    if (installing.state === 'installed' && navigator.serviceWorker.controller) announce()
  })
  if (reg.waiting && navigator.serviceWorker.controller) announce()
}

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (applying) window.location.reload()
  })

  retireAncestorWorkers()
    .catch(() => {})
    .then(async () => {
      try {
        await ensureRegistration()
      } catch {
        // Registration can fail offline; checks retry later.
      }
      window.setInterval(checkForUpdate, CHECK_INTERVAL)
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') void checkForUpdate()
      })
      window.addEventListener('focus', () => void checkForUpdate())
      window.addEventListener('online', () => void checkForUpdate())
      void checkForUpdate()
    })
}

if (navigator.storage?.persist) {
  navigator.storage.persist().catch(() => {})
}
