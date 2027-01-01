import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Writable } from 'node:stream'
import {
  BUILD_HINT,
  cachePolicy,
  createStaticApp,
  normalisePrefix,
  planRequest,
} from './static.mjs'

const MOUNT = '/pwa/ide/'
const BARE = MOUNT.slice(0, -1)

function fixture() {
  const dir = mkdtempSync(join(tmpdir(), 'local-ops-static-'))
  const root = join(dir, 'dist-web')
  mkdirSync(join(root, 'assets'), { recursive: true })
  mkdirSync(join(root, 'icons'), { recursive: true })
  writeFileSync(join(root, 'index.html'), '<!doctype html><title>app</title>')
  writeFileSync(join(root, 'sw.js'), 'self.addEventListener("install", () => {})')
  writeFileSync(join(root, 'manifest.webmanifest'), '{"name":"app"}')
  writeFileSync(join(root, 'workbox-abc123.js'), '/* workbox */')
  writeFileSync(join(root, 'assets', 'index-abc.js'), 'console.log(1)')
  writeFileSync(join(root, 'icons', 'icon-192.png'), 'png')
  writeFileSync(join(dir, 'secret.txt'), 'do not serve me')
  return { dir, root, cleanup: () => rmSync(dir, { recursive: true, force: true }) }
}

function plan(root, pathname, method = 'GET') {
  return planRequest({ root, mount: MOUNT, pathname, method })
}

class Sink extends Writable {
  constructor() {
    super()
    this.chunks = []
    this.status = null
    this.headers = null
  }
  writeHead(status, headers) {
    this.status = status
    this.headers = headers
  }
  _write(chunk, _encoding, callback) {
    this.chunks.push(Buffer.from(chunk))
    callback()
  }
  body() {
    return Buffer.concat(this.chunks).toString('utf8')
  }
}

test('the mount prefix normalises to a leading and trailing slash', () => {
  assert.equal(normalisePrefix('notatnik'), '/notatnik/')
  assert.equal(normalisePrefix('/notatnik'), '/notatnik/')
  assert.equal(normalisePrefix('/'), '/')
  assert.equal(normalisePrefix(''), '/')
})

test('hashed assets are immutable, the shell and worker are not', () => {
  assert.equal(cachePolicy('assets/index-abc.js'), 'public, max-age=31536000, immutable')
  assert.equal(cachePolicy('index.html'), 'no-cache')
  assert.equal(cachePolicy('sw.js'), 'no-cache')
  assert.equal(cachePolicy('manifest.webmanifest'), 'no-cache')
  assert.equal(cachePolicy('workbox-abc123.js'), 'no-cache')
  assert.equal(cachePolicy('icons/icon-192.png'), 'public, max-age=86400')
})

test('requests outside the mount are somebody else\'s', () => {
  const box = fixture()
  try {
    assert.equal(plan(box.root, '/'), null)
    assert.equal(plan(box.root, '/api/ping'), null)
    assert.equal(plan(box.root, '/notatnikx'), null)
  } finally {
    box.cleanup()
  }
})

test('the mount serves the shell, assets and the worker with the right headers', () => {
  const box = fixture()
  try {
    const shell = plan(box.root, MOUNT)
    assert.equal(shell.type, 'file')
    assert.match(shell.file, /index\.html$/)
    assert.equal(shell.headers['content-type'], 'text/html; charset=utf-8')
    assert.equal(shell.headers['cache-control'], 'no-cache')

    const asset = plan(box.root, `${MOUNT}assets/index-abc.js`)
    assert.equal(asset.headers['content-type'], 'text/javascript; charset=utf-8')
    assert.equal(asset.headers['cache-control'], 'public, max-age=31536000, immutable')

    const worker = plan(box.root, `${MOUNT}sw.js`)
    assert.equal(worker.headers['cache-control'], 'no-cache')
    assert.equal(worker.headers['content-type'], 'text/javascript; charset=utf-8')

    const manifest = plan(box.root, `${MOUNT}manifest.webmanifest`)
    assert.equal(manifest.headers['content-type'], 'application/manifest+json; charset=utf-8')

    const icon = plan(box.root, `${MOUNT}icons/icon-192.png`)
    assert.equal(icon.headers['content-type'], 'image/png')
  } finally {
    box.cleanup()
  }
})

test('the bare mount redirects and unknown routes fall back to the shell', () => {
  const box = fixture()
  try {
    assert.deepEqual(
      { type: plan(box.root, BARE).type, location: plan(box.root, BARE).location },
      { type: 'redirect', location: MOUNT },
    )
    const route = plan(box.root, `${MOUNT}cart`)
    assert.equal(route.type, 'file')
    assert.match(route.file, /index\.html$/)
    // A missing file with an extension is a 404, not the shell.
    assert.equal(plan(box.root, `${MOUNT}assets/missing.js`).status, 404)
    // An extensionless path, including a directory, is a client route.
    assert.match(plan(box.root, `${MOUNT}icons/`).file, /index\.html$/)
  } finally {
    box.cleanup()
  }
})

test('encoded traversal and malformed paths never leave the root', () => {
  const box = fixture()
  try {
    assert.equal(plan(box.root, `${MOUNT}%2e%2e%2fsecret.txt`).status, 404)
    assert.equal(plan(box.root, `${MOUNT}%2e%2e/%2e%2e/secret.txt`).status, 404)
    assert.equal(plan(box.root, `${MOUNT}%E0%A4%A`).status, 400)
  } finally {
    box.cleanup()
  }
})

test('only GET and HEAD are served', () => {
  const box = fixture()
  try {
    const rejected = plan(box.root, MOUNT, 'POST')
    assert.equal(rejected.status, 405)
    assert.equal(rejected.headers.allow, 'GET, HEAD')
    assert.equal(plan(box.root, MOUNT, 'HEAD').type, 'file')
  } finally {
    box.cleanup()
  }
})

test('a missing build answers with the build hint instead of crashing', () => {
  const box = fixture()
  try {
    const missing = plan(join(box.root, 'nope'), MOUNT)
    assert.equal(missing.status, 404)
    assert.equal(missing.message, BUILD_HINT)
  } finally {
    box.cleanup()
  }
})

test('serve() writes the plan to the response', async () => {
  const box = fixture()
  const app = createStaticApp({ root: box.root, prefix: MOUNT })
  const finished = (sink) => new Promise((resolve) => sink.on('finish', resolve))
  try {
    const get = new Sink()
    assert.equal(app.serve({ method: 'GET' }, get, MOUNT), true)
    await finished(get)
    assert.equal(get.status, 200)
    assert.match(get.body(), /<!doctype html>/)

    const head = new Sink()
    assert.equal(app.serve({ method: 'HEAD' }, head, `${MOUNT}sw.js`), true)
    assert.equal(head.status, 200)
    assert.equal(head.body(), '')

    const redirect = new Sink()
    assert.equal(app.serve({ method: 'GET' }, redirect, BARE), true)
    assert.equal(redirect.status, 302)
    assert.equal(redirect.headers.location, MOUNT)

    const elsewhere = new Sink()
    assert.equal(app.serve({ method: 'GET' }, elsewhere, '/api/state'), false)
  } finally {
    box.cleanup()
  }
})
