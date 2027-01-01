import { createServer } from 'node:http'
import { timingSafeEqual } from 'node:crypto'
import { existsSync } from 'node:fs'
import {
  CONFIG_FILE,
  FAVORITOS_DIST,
  FAVORITOS_PREFIX,
  HOST,
  LOG_DIR,
  NOTATNIK_DIST,
  NOTATNIK_PREFIX,
  PORT,
  STORE_DIR,
  baseEnv,
  connectionUrl,
  ensureDirs,
  loadToken,
} from './config.mjs'
import { serviceActions, jobActions, launcherActions } from './actions.mjs'
import { createServices } from './services.mjs'
import { createLaunchers } from './launchers.mjs'
import { createMonitor } from './monitor.mjs'
import { createProjects, loadRegistry } from './projects.mjs'
import { createLinks } from './links.mjs'
import { loadLayout } from './layout.mjs'
import { allowedOrigin, corsHeaders, isExtensionCaller } from './cors.mjs'
import { KillError, createKiller } from './kill.mjs'
import { HttpError, createJobRunner } from './jobs.mjs'
import { STORE_LIMIT, createStore, etagOf } from './store.mjs'
import { proxyFetch } from './fetch.mjs'
import { createStaticApp } from './static.mjs'

const flags = new Set(process.argv.slice(2))

ensureDirs()
const token = loadToken({ reset: flags.has('--reset-token') })
const env = baseEnv()

const services = createServices({ services: serviceActions, env, logDir: LOG_DIR })
const launchers = createLaunchers({ launchers: launcherActions, env, logDir: LOG_DIR })
const jobs = createJobRunner({ logDir: LOG_DIR, env, cwd: process.cwd() })
const monitor = createMonitor()
const killer = createKiller()
const projects = createProjects({ env, logDir: LOG_DIR })
const links = createLinks()
const store = createStore()
const notatnik = createStaticApp({ root: NOTATNIK_DIST, prefix: NOTATNIK_PREFIX })
const favoritos = createStaticApp({ root: FAVORITOS_DIST, prefix: FAVORITOS_PREFIX })

const publicActions = jobActions.map((action) => ({
  id: action.id,
  label: action.label,
  category: action.category ?? 'Other',
  description: action.description,
  params: action.params ?? [],
  timeoutMs: action.timeoutMs ?? null,
}))

// The board's composition comes from server/layout.json, re-read on every
// request so an edit shows up on the next refresh. The registry is the set of
// things a ref may name.
const layoutRegistry = {
  services: serviceActions,
  launchers: launcherActions,
  actions: jobActions,
}

function layoutCategories(layout) {
  const found = []
  const add = (category) => {
    const value = category ?? 'Other'
    if (!found.includes(value)) found.push(value)
  }

  for (const lane of layout.lanes) {
    // A group item and a bare tile item both carry a `tiles` array.
    for (const item of lane.items) {
      for (const tile of item.tiles) add(tile.category)
    }
  }

  return found
}

function send(res, status, body, headers = {}) {
  const payload = typeof body === 'string' ? body : JSON.stringify(body)
  res.writeHead(status, {
    'content-type': typeof body === 'string' ? 'text/plain; charset=utf-8' : 'application/json',
    'cache-control': 'no-store',
    ...headers,
  })
  res.end(payload)
}


function hostAllowed(req) {
  const host = String(req.headers.host ?? '')
  return host === `${HOST}:${PORT}` || host === `localhost:${PORT}`
}

function tokenOk(req, url) {
  const given = req.headers['x-token'] ?? url.searchParams.get('t')
  if (typeof given !== 'string' || given.length === 0) return false
  const a = Buffer.from(given)
  const b = Buffer.from(token)
  return a.length === b.length && timingSafeEqual(a, b)
}

async function readJson(req, { limit = 64 * 1024 } = {}) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > limit) throw new HttpError(413, 'Body too large')
    chunks.push(chunk)
  }
  if (chunks.length === 0) return {}
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    throw new HttpError(400, 'Invalid JSON body')
  }
}

async function statePayload() {
  const [serviceState, launcherState] = await Promise.all([
    services.snapshot(),
    launchers.snapshot(),
  ])
  // A project ref names an opener, so the resolver needs the same openers the
  // Projects view offers — including any the user added to projects.json.
  const layout = loadLayout(layoutRegistry, { openers: loadRegistry().openers })
  return {
    server: { ok: true, version: '0.1.0', now: Date.now(), logDir: LOG_DIR },
    services: serviceState,
    launchers: launcherState,
    actions: publicActions,
    categories: layoutCategories(layout),
    layout: { lanes: layout.lanes, warnings: layout.warnings, source: layout.source },
    jobs: jobs.list(20),
  }
}

function landingPage() {
  const url = connectionUrl(token)
  return `<!doctype html>
<meta charset="utf-8">
<title>Local Ops</title>
<meta name="referrer" content="no-referrer">
<style>
  body { font: 14px/1.5 ui-sans-serif, -apple-system, sans-serif; margin: 0; padding: 40px 24px; background: #0b0b0c; color: #e7e5e4; }
  main { max-width: 620px; margin: 0 auto; }
  h1 { font-size: 18px; margin: 0 0 4px; }
  p { color: #a8a29e; }
  code { display: block; margin: 14px 0; padding: 12px 14px; background: #1c1917; border: 1px solid #292524; border-radius: 8px; color: #fdba74; word-break: break-all; font-size: 13px; }
  button { font: inherit; padding: 7px 12px; border-radius: 7px; border: 1px solid #44403c; background: #292524; color: #e7e5e4; cursor: pointer; }
  .ok { color: #4ade80; }
  ol { color: #a8a29e; padding-left: 18px; }
</style>
<main>
  <h1>Local Ops <span class="ok">● running</span></h1>
  <p>Paste this connection URL into the extension (Settings) — it carries the token once, then the extension remembers it.</p>
  <code id="url">${url}</code>
  <button onclick="navigator.clipboard.writeText(location.origin + '/?t=${token}')">Copy connection URL</button>
  <ol>
    <li>chrome://extensions → Load unpacked → <code style="display:inline;padding:0;background:none;border:0">dist/</code></li>
    <li>Open the extension → <b>Settings</b> → paste the URL above → Save.</li>
  </ol>
</main>`
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', `http://${HOST}:${PORT}`)
  const origin = allowedOrigin(req.headers.origin)

  if (req.method === 'OPTIONS') {
    if (!origin) return send(res, 403, { error: 'Origin not allowed' })
    res.writeHead(204, corsHeaders(origin))
    return res.end()
  }

  if (!hostAllowed(req)) return send(res, 403, { error: 'Bad Host header' })

  const cors = corsHeaders(origin)

  try {
    // The landing page is the pairing step: it may be read without a token,
    // but only from 127.0.0.1 (the Host check above) and it is never readable
    // cross-origin because no CORS header is attached.
    if (req.method === 'GET' && url.pathname === '/') {
      return send(res, 200, landingPage(), {
        'content-type': 'text/html; charset=utf-8',
        'x-frame-options': 'DENY',
        'referrer-policy': 'no-referrer',
      })
    }

    // The hosted web apps are static files under their own subpaths, served
    // without the token for the same reason as the landing page: a page's
    // subresources cannot carry it. They only read from their dist folders.
    if (notatnik.serve(req, res, url.pathname)) return
    if (favoritos.serve(req, res, url.pathname)) return

    // Unauthenticated by design: both extensions find the server by probing it,
    // and it carries nothing but the app's name. CORS still limits who can read
    // the answer; the token guards everything that does anything.
    if (url.pathname === '/api/ping') {
      if (req.method !== 'GET') return send(res, 405, { error: 'Use GET' }, cors)
      return send(res, 200, { app: 'local-ops', version: '0.1.0', stores: true }, cors)
    }

    // An extension page is trusted without the token, on every route: both
    // extensions find the server by port and connect themselves, so a fresh
    // install has nothing to paste. The boundary is the origin — a web page on
    // localhost, a native request with no Origin, and every ordinary caller
    // still need the token. Any extension installed in a browser on this
    // machine can therefore drive local-ops; that is the trade-off.
    // The raw header, not the filtered `origin`: a disallowed page origin must
    // not collapse into "no Origin" and inherit the extension header's trust.
    const trustedExtension = isExtensionCaller(
      req.headers.origin,
      req.headers['x-local-ops-client'],
    )
    if (!trustedExtension && !tokenOk(req, url)) {
      return send(res, 401, { error: 'Missing or invalid token' }, cors)
    }

    if (req.method === 'GET' && url.pathname === '/api/health') {
      return send(res, 200, { ok: true, version: '0.1.0' }, cors)
    }

    if (url.pathname === '/api/fetch') {
      if (req.method !== 'POST') return send(res, 405, { error: 'Use POST' }, cors)
      const body = await readJson(req, { limit: 128 * 1024 })
      return send(res, 200, await proxyFetch(body), cors)
    }

    if (req.method === 'GET' && url.pathname === '/api/state') {
      return send(res, 200, await statePayload(), cors)
    }

    if (url.pathname === '/api/monitor') {
      if (req.method !== 'GET') return send(res, 405, { error: 'Use GET' }, cors)
      const fresh = url.searchParams.get('fresh') === '1'
      return send(res, 200, await monitor.snapshot({ fresh }), cors)
    }

    const monitorSection = url.pathname.match(/^\/api\/monitor\/(system|storage|processes|ports)$/)
    if (monitorSection) {
      if (req.method !== 'GET') return send(res, 405, { error: 'Use GET' }, cors)
      const fresh = url.searchParams.get('fresh') === '1'
      return send(res, 200, await monitor[monitorSection[1]]({ fresh }), cors)
    }

    if (url.pathname === '/api/projects/config') {
      if (req.method === 'GET') return send(res, 200, await projects.readConfig(), cors)
      if (req.method === 'PUT') {
        const body = await readJson(req)
        return send(res, 200, await projects.saveConfig(body), cors)
      }
      if (req.method === 'DELETE') {
        return send(res, 200, await projects.resetConfig(), cors)
      }
      return send(res, 405, { error: 'Use GET, PUT, or DELETE' }, cors)
    }

    if (url.pathname === '/api/projects/config/validate') {
      if (req.method !== 'POST') return send(res, 405, { error: 'Use POST' }, cors)
      const body = await readJson(req)
      return send(res, 200, await projects.validateConfig(body), cors)
    }

    if (url.pathname === '/api/projects/pick-folder') {
      if (req.method !== 'POST') return send(res, 405, { error: 'Use POST' }, cors)
      const body = await readJson(req)
      return send(res, 200, await projects.pickFolder(body), cors)
    }

    if (url.pathname === '/api/projects') {
      if (req.method !== 'GET') return send(res, 405, { error: 'Use GET' }, cors)
      const fresh = url.searchParams.get('fresh') === '1'
      return send(res, 200, await projects.snapshot({ fresh }), cors)
    }

    if (url.pathname === '/api/projects/open') {
      if (req.method !== 'POST') return send(res, 405, { error: 'Use POST' }, cors)
      const body = await readJson(req)
      return send(res, 200, await projects.open(body?.projectId, body?.openerId), cors)
    }

    if (url.pathname === '/api/links/open') {
      if (req.method !== 'POST') return send(res, 405, { error: 'Use POST' }, cors)
      const body = await readJson(req)
      return send(res, 200, await links.open(body), cors)
    }

    // Named JSON stores, for tools that keep a document current through the
    // browser: one CRUD surface, no paths. Favoritos is the first client.
    if (url.pathname === '/api/store') {
      if (req.method !== 'GET') return send(res, 405, { error: 'Use GET' }, cors)
      return send(res, 200, { stores: store.list() }, cors)
    }

    const storeName = url.pathname.match(/^\/api\/store\/([^/]+)$/)
    if (storeName) {
      const name = decodeURIComponent(storeName[1])

      if (req.method === 'GET') {
        const entry = store.read(name)
        if (!entry) return send(res, 404, { error: 'No such store' }, cors)
        return send(res, 200, entry.text, {
          ...cors,
          'content-type': 'application/json; charset=utf-8',
          etag: etagOf(entry.stamp),
          'x-store-updated-at': entry.updatedAt,
        })
      }

      if (req.method === 'PUT') {
        const ifMatch = req.headers['if-match'] ?? null
        const body = await readJson(req, { limit: STORE_LIMIT })
        const saved = store.write(name, body, { ifMatch })
        return send(res, 200, saved, {
          ...cors,
          etag: etagOf(saved.stamp),
          'x-store-updated-at': saved.updatedAt,
        })
      }

      if (req.method === 'DELETE') {
        const ifMatch = req.headers['if-match'] ?? null
        if (!store.remove(name, { ifMatch })) {
          return send(res, 404, { error: 'No such store' }, cors)
        }
        res.writeHead(204, cors)
        return res.end()
      }

      return send(res, 405, { error: 'Use GET, PUT or DELETE' }, cors)
    }

    if (url.pathname === '/api/processes/kill') {
      if (req.method !== 'POST') return send(res, 405, { error: 'Use POST' }, cors)
      const body = await readJson(req)
      const outcome = await killer.kill(body?.pids)
      return send(res, 200, outcome, cors)
    }

    const serviceOp = url.pathname.match(/^\/api\/services\/([\w-]+)\/(start|stop|restart)$/)
    if (serviceOp) {
      if (req.method !== 'POST') return send(res, 405, { error: 'Use POST' }, cors)
      const service = services.find(serviceOp[1])
      if (!service) return send(res, 404, { error: 'Unknown service' }, cors)
      if (!service.cwd || !existsSync(service.cwd)) {
        return send(res, 400, { error: `AEM SDK not found at ${service.cwd}` }, cors)
      }

      const body = await readJson(req)
      const op = serviceOp[2]
      const accepted =
        op === 'start'
          ? services.start(service)
          : op === 'stop'
            ? services.stop(service, { force: Boolean(body?.force) })
            : services.restart(service)

      if (!accepted) return send(res, 409, { error: 'That service is already changing state' }, cors)
      return send(res, 202, { ok: true, op }, cors)
    }

    const launcherOp = url.pathname.match(/^\/api\/launchers\/([\w-]+)\/(launch|quit|relaunch)$/)
    if (launcherOp) {
      if (req.method !== 'POST') return send(res, 405, { error: 'Use POST' }, cors)
      const launcher = launchers.find(launcherOp[1])
      if (!launcher) return send(res, 404, { error: 'Unknown launcher' }, cors)
      const op = launcherOp[2]
      const view = await launchers[op](launcher)
      return send(res, 200, { ok: true, launcher: view }, cors)
    }

    const serviceLog = url.pathname.match(/^\/api\/services\/([\w-]+)\/log$/)
    if (serviceLog && req.method === 'GET') {
      const service = services.find(serviceLog[1])
      if (!service) return send(res, 404, { error: 'Unknown service' }, cors)
      const lines = Number(url.searchParams.get('lines') ?? 120)
      return send(res, 200, { lines: await services.logTail(service, Math.min(Math.max(lines, 1), 500)) }, cors)
    }

    if (req.method === 'POST' && url.pathname.startsWith('/api/runs/')) {
      const actionId = url.pathname.slice('/api/runs/'.length)
      const action = jobActions.find((entry) => entry.id === actionId)
      if (!action) return send(res, 404, { error: 'Unknown action' }, cors)
      const body = await readJson(req)
      const job = jobs.run(action, body?.values ?? {})
      return send(res, 202, { job: jobs.get(job.id, 0) }, cors)
    }

    const cancel = url.pathname.match(/^\/api\/jobs\/([\w-]+)\/cancel$/)
    if (cancel && req.method === 'POST') {
      const job = jobs.get(cancel[1], 0)
      if (!job) return send(res, 404, { error: 'Unknown job' }, cors)
      const cancelled = jobs.cancelById(cancel[1])
      return send(res, 200, { ok: cancelled }, cors)
    }

    const stream = url.pathname.match(/^\/api\/jobs\/([\w-]+)\/stream$/)
    if (stream && req.method === 'GET') {
      const id = stream[1]
      const snapshot = jobs.get(id, 1000)
      if (!snapshot) return send(res, 404, { error: 'Unknown job' }, cors)

      res.writeHead(200, {
        ...cors,
        'content-type': 'text/event-stream; charset=utf-8',
        'cache-control': 'no-store',
        connection: 'keep-alive',
        'x-accel-buffering': 'no',
      })
      res.write(`event: snapshot\ndata: ${JSON.stringify(snapshot)}\n\n`)

      const unsubscribe = jobs.subscribe(id, res)
      const ping = setInterval(() => {
        try {
          res.write(': ping\n\n')
        } catch {
          // closed
        }
      }, 15_000)

      req.on('close', () => {
        clearInterval(ping)
        unsubscribe?.()
      })
      return
    }

    const jobById = url.pathname.match(/^\/api\/jobs\/([\w-]+)$/)
    if (jobById && req.method === 'GET') {
      const job = jobs.get(jobById[1], 1000)
      if (!job) return send(res, 404, { error: 'Unknown job' }, cors)
      return send(res, 200, job, cors)
    }

    return send(res, 404, { error: 'Not found' }, cors)
  } catch (error) {
    const status = error instanceof HttpError || error instanceof KillError ? error.status : 500
    if (status >= 500) console.error(error)
    return send(res, status, { error: error.message, details: error.details }, cors)
  }
})

server.listen(PORT, HOST, () => {
  const url = connectionUrl(token)
  console.log('')
  console.log(`  Local Ops  ·  http://${HOST}:${PORT}`)
  console.log(
    `  Notatnik   ·  http://${HOST}:${PORT}${notatnik.mount}${
      existsSync(notatnik.root) ? '' : '  (build missing: npm run build:web)'
    }`,
  )
  console.log(
    `  Favoritos  ·  http://${HOST}:${PORT}${favoritos.mount}${
      existsSync(favoritos.root) ? '' : '  (build missing: npm run build:web)'
    }`,
  )
  console.log('')
  console.log(`  Pair the extension with:  ${url}`)
  console.log(`  Config:                   ${CONFIG_FILE}`)
  console.log(`  Logs:                     ${LOG_DIR}`)
  console.log(`  Services:                 ${serviceActions.map((s) => `${s.label} (${s.port})`).join(', ')}`)
  console.log(`  Launchers:                ${launcherActions.map((l) => l.label).join(', ')}`)
  console.log(`  Jobs:                     ${jobActions.map((j) => j.label).join(', ')}`)
  console.log('  Projects:                 GET /api/projects (roots in ~/.config/local-ops/projects.json)')
  console.log(`  Stores:                   GET /api/store (JSON files in ${STORE_DIR})`)
  console.log('')
})

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    server.close(() => process.exit(0))
    // AEM instances are started detached, so they keep running when the
    // dashboard exits; that is the point of the probe-based status.
    setTimeout(() => process.exit(0), 500).unref()
  })
}
