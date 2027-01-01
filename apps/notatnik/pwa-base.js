// Where the web build is mounted. Shared by vite.config.web.js and
// scripts/serve-web.mjs so the build, the service worker scope and the server
// cannot disagree.
//
//   PWA_BASE=/pwa/ide/ npm run build:web   # mount under local-ops (default)
//   PWA_BASE=/ npm run build:web           # serve at an origin root
//
// The path is not part of the browser's storage origin: switching the path
// keeps IndexedDB, but it does change the service worker scope, so remove an
// older install before using the new path.

export const PWA_BASE = normalise(process.env.PWA_BASE ?? '/pwa/ide/')

function normalise(value) {
  const trimmed = String(value ?? '').trim()
  if (!trimmed || trimmed === '/') return '/'
  const leading = trimmed.startsWith('/') ? trimmed : `/${trimmed}`
  return leading.endsWith('/') ? leading : `${leading}/`
}
