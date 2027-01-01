#!/usr/bin/env node
// Serves dist-web/ as the installed PWA.
//
//   npm run serve:web          http://localhost:32001/pwa/ide/
//   PORT=32002 npm run serve:web
//   PWA_BASE=/ npm run serve:web   (after building with the same base)
//
// Zero dependencies on purpose: Node's http module is enough for a local,
// single-user app, and it lets us set the headers `vite preview` does not:
// hashed assets are immutable, while index.html, the service worker and the
// web manifest must never be cached or an update never reaches the browser.
//
// The origin is part of the app's storage. Changing PORT (or localhost vs
// 127.0.0.1) gives the browser a new origin, so IndexedDB — workspaces,
// buffers, session — starts empty and the old install keeps its own copy.

import { createServer } from 'node:http'
import { createReadStream, existsSync, statSync } from 'node:fs'
import { extname, join, normalize, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PWA_BASE } from '../pwa-base.js'

const ROOT = resolve(fileURLToPath(new URL('../dist-web', import.meta.url)))
const PORT = Number(process.env.PORT ?? 32001)
const HOST = process.env.HOST ?? '127.0.0.1'
const BASE = PWA_BASE

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.map': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
}

// The service worker and the pages that register it must revalidate every
// time, otherwise a new build stays invisible until the cache ages out.
function cacheControl(relative) {
  if (
    relative === '' ||
    relative === 'index.html' ||
    relative === 'sw.js' ||
    relative === 'manifest.webmanifest' ||
    relative.startsWith('workbox-')
  ) {
    return 'no-cache'
  }
  if (relative.startsWith('assets/')) return 'public, max-age=31536000, immutable'
  return 'public, max-age=86400'
}

function send(response, status, body, headers = {}) {
  response.writeHead(status, { 'content-type': 'text/plain; charset=utf-8', ...headers })
  response.end(body)
}

function resolveFile(relative) {
  const decoded = decodeURIComponent(relative)
  const cleaned = normalize(decoded).replace(/^([/\\])+/, '')
  const target = join(ROOT, cleaned)
  // Never serve outside dist-web/.
  if (target !== ROOT && !target.startsWith(ROOT + sep)) return null
  if (!existsSync(target)) return null
  const stats = statSync(target)
  if (stats.isDirectory()) {
    const index = join(target, 'index.html')
    return existsSync(index) ? { file: index, size: statSync(index).size } : null
  }
  return { file: target, size: stats.size }
}

// An app installed at `/` before the move still has a root-scope service
// worker. It would keep controlling `/pwa/ide/` with its old precache, so the
// browser is handed a worker that unregisters itself and clears that cache.
const ROOT_CLEANUP_SW = `self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    await self.registration.unregister()
    for (const key of await caches.keys()) await caches.delete(key)
    for (const client of await self.clients.matchAll({ type: 'window' })) client.navigate(client.url)
  })())
})
`

const server = createServer((request, response) => {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    send(response, 405, 'Method not allowed', { allow: 'GET, HEAD' })
    return
  }

  const url = new URL(request.url, `http://${request.headers.host ?? 'localhost'}`)
  const pathname = url.pathname

  // Migration shim for a root-scope install, and a convenience redirect when
  // the address bar points at the origin instead of the app.
  if (BASE !== '/') {
    // Under a base deployment /sw.js is never ours (ours lives at BASE + sw.js),
    // so anything asking for it is an older root install: retire it.
    if (pathname === '/sw.js') {
      response.writeHead(200, {
        'content-type': 'text/javascript; charset=utf-8',
        'cache-control': 'no-cache',
        'x-content-type-options': 'nosniff',
      })
      response.end(request.method === 'HEAD' ? undefined : ROOT_CLEANUP_SW)
      return
    }
    if (pathname === '/' || pathname === BASE.slice(0, -1)) {
      response.writeHead(302, { location: BASE, 'cache-control': 'no-cache' })
      response.end()
      return
    }
    if (!pathname.startsWith(BASE)) {
      send(response, 404, `notatnik is served at ${BASE}`)
      return
    }
  }

  const relative = pathname.slice(BASE.length)
  let target = resolveFile(relative === '' ? 'index.html' : relative)
  // A missing asset is a missing file; a missing route is the app shell.
  if (!target && !extname(relative)) target = resolveFile('index.html')
  if (!target && (relative === '' || relative.endsWith('/'))) target = resolveFile('index.html')

  if (!target) {
    send(response, 404, 'Not found')
    return
  }

  const headers = {
    'content-type': TYPES[extname(target.file)] ?? 'application/octet-stream',
    'cache-control': cacheControl(relative),
    'content-length': String(target.size),
    'x-content-type-options': 'nosniff',
  }

  if (request.method === 'HEAD') {
    response.writeHead(200, headers)
    response.end()
    return
  }

  response.writeHead(200, headers)
  createReadStream(target.file).pipe(response)
})

if (!existsSync(join(ROOT, 'index.html'))) {
  console.error('dist-web/index.html is missing. Run `npm run build:web` first.')
  process.exit(1)
}

server.listen(PORT, HOST, () => {
  console.log(`notatnik web app: http://localhost:${PORT}${BASE}`)
  console.log(`serving ${ROOT}`)
  console.log('Keep this origin and path: changing them gives the app new storage.')
})
