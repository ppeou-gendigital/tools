// Where the web build is mounted. Shared by vite.config.web.js and the static
// server in local-ops so the asset URLs, the manifest scope and the service
// worker scope agree.
//
//   PWA_BASE=/pwa/favoritos/ npm run build:web
//   PWA_BASE=/ npm run build:web

export const PWA_BASE = normalise(process.env.PWA_BASE ?? '/pwa/favoritos/')

function normalise(value) {
  const trimmed = String(value ?? '').trim()
  if (!trimmed || trimmed === '/') return '/'
  const leading = trimmed.startsWith('/') ? trimmed : `/${trimmed}`
  return leading.endsWith('/') ? leading : `${leading}/`
}
