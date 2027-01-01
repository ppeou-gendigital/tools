// Service worker registration and persistence for the installed web build.
// This module is only referenced by index.html, never by ide.html.
//
// The worker is registered here rather than through `virtual:pwa-register` so
// the update path is explicit:
//   - registration uses `updateViaCache: 'none'`, so sw.js is always re-read
//   - the worker is checked on load, focus, reconnect and a timer
//   - a waiting worker is applied by SKIP_WAITING, then the page reloads once
//     the new worker takes control
//   - before that, the app flushes its buffers through `update-ready`

const BASE = import.meta.env.BASE_URL
const SCOPE = new URL(BASE, location.origin).href
const SW_URL = new URL('sw.js', new URL(BASE, location.origin)).href
const CHECK_INTERVAL = 60_000

let registration = null
let watching = false
let announced = false
let applying = false

function emit(name, detail) {
  window.dispatchEvent(new CustomEvent(name, { detail }))
}

// A previous install at `/` still controls this page with its own precache and
// would serve the old, base-less HTML. Retire any registration whose scope
// strictly contains this one before registering the new worker.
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
  if (announced || applying) return
  announced = true
  emit('notatnik:update-ready', { apply: activateWaiting })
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
  // No controller means this is the first install, not an update.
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

function trackInstall() {
  const worker = registration?.installing
  worker?.addEventListener('statechange', () => {
    if (worker.state === 'installed' && navigator.serviceWorker.controller) announce()
  })
}

async function checkForUpdate() {
  if (applying || !navigator.onLine) return
  const reg = await ensureRegistration()
  if (!reg) return
  try {
    // Always a real network read: `updateViaCache: 'none'` plus the server's
    // no-cache header on sw.js.
    await reg.update()
  } catch (error) {
    return
  }
  trackInstall()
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

  navigator.serviceWorker?.ready
    ?.then(() => emit('notatnik:offline-ready'))
    .catch(() => {})
}

// `unlimitedStorage` does not exist outside the extension: ask the browser to
// keep IndexedDB (workspaces, buffers, session) instead of evicting it under
// storage pressure.
if (navigator.storage?.persist) {
  navigator.storage.persist().catch(() => {})
}
