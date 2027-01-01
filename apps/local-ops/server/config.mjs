import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { homedir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

export const HOME = homedir()
export const ROOT = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '')
export const HOST = '127.0.0.1'
export const PORT = Number(process.env.PORT ?? 23001)

// Where the local AEM SDK lives; override with AEM_SDK_DIR.
export const AEM_SDK_DIR = process.env.AEM_SDK_DIR ?? join(HOME, 'aem', 'sdk')
export const JAVA_HOME =
  process.env.JAVA_HOME ?? join(HOME, 'aem', 'tools', 'jdk-21.jdk', 'Contents', 'Home')

// The sibling apps in this workspace sit next to ROOT (apps/local-ops), so the
// hosted builds are found without reaching outside the checkout.
const APPS_DIR = dirname(ROOT)

// The notatnik PWA is served as static files from this path, without the API
// token. Point NOTATNIK_DIST at its dist-web/ output; missing means the route
// answers 404 with a build hint.
export const NOTATNIK_PREFIX = process.env.NOTATNIK_PREFIX ?? '/pwa/ide/'
export const NOTATNIK_DIST =
  process.env.NOTATNIK_DIST ?? join(APPS_DIR, 'notatnik', 'dist-web')

// The favoritos board is hosted the same way, from its own build.
export const FAVORITOS_PREFIX = process.env.FAVORITOS_PREFIX ?? '/pwa/favoritos/'
export const FAVORITOS_DIST =
  process.env.FAVORITOS_DIST ?? join(APPS_DIR, 'favoritos', 'dist-web')

export const CONFIG_DIR = join(HOME, '.config', 'local-ops')
export const CONFIG_FILE = join(CONFIG_DIR, 'config.json')
// Project scan roots, markers, and app handlers. Missing means "defaults";
// the file is re-read on every scan, so edits apply without a restart.
export const PROJECTS_CONFIG_FILE = join(CONFIG_DIR, 'projects.json')
// Named JSON documents other tools keep current through /api/store/:name.
export const STORE_DIR = join(CONFIG_DIR, 'store')
export const LOG_DIR = join(HOME, 'Library', 'Logs', 'Local Ops')

export function ensureDirs() {
  for (const dir of [CONFIG_DIR, STORE_DIR, LOG_DIR]) mkdirSync(dir, { recursive: true })
}

// A launchd-started process gets a nearly empty PATH and no JAVA_HOME, and the
// AEM quickstart scripts call `java` by name, so both are set here once.
export function baseEnv() {
  const env = { ...process.env }
  env.JAVA_HOME = JAVA_HOME
  const javaBin = join(JAVA_HOME, 'bin')
  const path = env.PATH ?? '/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin'
  if (existsSync(javaBin) && !path.split(':').includes(javaBin)) {
    env.PATH = `${javaBin}:${path}`
  }
  env.LANG ??= 'en_US.UTF-8'
  return env
}

export function loadToken({ reset = false } = {}) {
  ensureDirs()

  if (!reset) {
    try {
      const stored = JSON.parse(readFileSync(CONFIG_FILE, 'utf8'))
      if (typeof stored.token === 'string' && stored.token.length >= 24) return stored.token
    } catch {
      // fall through and create one
    }
  }

  const token = randomBytes(24).toString('hex')
  writeFileSync(CONFIG_FILE, `${JSON.stringify({ token }, null, 2)}\n`, { mode: 0o600 })
  try {
    chmodSync(CONFIG_FILE, 0o600)
  } catch {
    // best effort on non-POSIX filesystems
  }
  return token
}

export function connectionUrl(token) {
  return `http://${HOST}:${PORT}/?t=${token}`
}
