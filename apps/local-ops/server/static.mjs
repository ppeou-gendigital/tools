// Static mount for a built single-page app served from a subpath, without the
// API token.
//
// The token cannot apply to a page's subresources: `?t=` lives on the page URL
// and headers set by the page do not travel with `<script src>`. Like the
// pairing page, this route is therefore reachable without a token, and the
// Host check plus the loopback bind remain the boundary. It only ever reads
// files, and only from the configured root.
//
// Paths are resolved through a pure `route()` step so the mapping, headers and
// 404s can be tested without a socket.

import { createReadStream, existsSync, statSync } from 'node:fs'
import { extname, normalize, resolve, sep } from 'node:path'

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

export const BUILD_HINT =
  'The app build is missing. Run `npm run build:web -w notatnik` from the workspace root.'

export function normalisePrefix(value) {
  const trimmed = String(value ?? '').trim()
  if (!trimmed || trimmed === '/') return '/'
  const leading = trimmed.startsWith('/') ? trimmed : `/${trimmed}`
  return leading.endsWith('/') ? leading : `${leading}/`
}

// Hashed build output is immutable; the shell, the service worker and the
// manifest must revalidate or an update never lands.
export function cachePolicy(relative) {
  if (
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

function resolveFile(root, relative) {
  const target = resolve(root, relative)
  if (target !== root && !target.startsWith(root + sep)) return null
  if (!existsSync(target)) return null
  const stats = statSync(target)
  if (stats.isDirectory()) {
    const index = resolve(target, 'index.html')
    if (!existsSync(index)) return null
    return { file: index, relative: `${relative.replace(/\/?$/, '/')}index.html` }
  }
  return { file: target, relative }
}

export function planRequest({ root, mount, pathname, method = 'GET' }) {
  const bare = mount === '/' ? '' : mount.slice(0, -1)
  if (mount !== '/' && pathname !== bare && !pathname.startsWith(mount)) return null

  if (method !== 'GET' && method !== 'HEAD') {
    return { type: 'error', status: 405, message: 'Method not allowed', headers: { allow: 'GET, HEAD' } }
  }
  if (mount !== '/' && pathname === bare) {
    return { type: 'redirect', status: 302, location: mount }
  }
  if (!existsSync(root)) {
    return { type: 'error', status: 404, message: BUILD_HINT }
  }

  let relative
  try {
    relative = decodeURIComponent(pathname.slice(mount.length))
  } catch {
    return { type: 'error', status: 400, message: 'Malformed path' }
  }

  // `resolve` collapses any `..` before the containment check below.
  const candidate = normalize(relative).replace(/^([/\\])+/, '')
  // normalize('') is '.', which is the mount root, not a name.
  const cleaned = candidate === '.' ? '' : candidate
  let found = resolveFile(root, cleaned === '' ? 'index.html' : cleaned)
  // A missing asset is a missing file; a missing route is the app shell.
  if (!found && !extname(cleaned)) found = resolveFile(root, 'index.html')
  if (!found) return { type: 'error', status: 404, message: 'Not found' }

  const size = statSync(found.file).size
  return {
    type: 'file',
    status: 200,
    file: found.file,
    headers: {
      'content-type': TYPES[extname(found.file)] ?? 'application/octet-stream',
      'cache-control': cachePolicy(found.relative),
      'content-length': String(size),
      'x-content-type-options': 'nosniff',
    },
  }
}

function sendText(res, status, body, headers = {}) {
  res.writeHead(status, { 'content-type': 'text/plain; charset=utf-8', ...headers })
  res.end(body)
}

export function createStaticApp({ root, prefix }) {
  const mount = normalisePrefix(prefix)
  const options = { root: resolve(root), mount }

  return {
    mount,
    root: options.root,
    route(pathname, method = 'GET') {
      return planRequest({ ...options, pathname, method })
    },
    // Returns true when the request belonged to this mount.
    serve(req, res, pathname) {
      const plan = planRequest({ ...options, pathname, method: req.method })
      if (!plan) return false
      if (plan.type === 'redirect') {
        res.writeHead(302, { location: plan.location, 'cache-control': 'no-cache' })
        res.end()
        return true
      }
      if (plan.type === 'error') {
        sendText(res, plan.status, plan.message, plan.headers)
        return true
      }
      res.writeHead(plan.status, plan.headers)
      if (req.method === 'HEAD') {
        res.end()
        return true
      }
      createReadStream(plan.file).pipe(res)
      return true
    },
  }
}
