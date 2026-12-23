import { spawn } from 'node:child_process'
import { HttpError } from './jobs.mjs'

// The popup's link tiles run inside Chrome, but the pages they point at (Plex,
// NextPVR, HDHomeRun) are opened in Firefox, which plays them better. `open`
// hands the URL to the named app, so the browser name and the URL become two
// argv elements — never a shell word — and only a known app can be asked for.
export const DEFAULT_APP = 'Firefox'
export const LINK_APPS = ['Firefox', 'Safari', 'Google Chrome', 'Opera']

function run(bin, args) {
  return new Promise((resolve) => {
    let child
    try {
      child = spawn(bin, args, { stdio: ['ignore', 'pipe', 'pipe'] })
    } catch (error) {
      resolve({ code: -1, out: '', err: error.message })
      return
    }
    let out = ''
    let err = ''
    child.stdout?.on('data', (chunk) => {
      out += chunk
    })
    child.stderr?.on('data', (chunk) => {
      err += chunk
    })
    child.on('error', (error) => resolve({ code: -1, out, err: error.message }))
    child.on('close', (code) => resolve({ code: code ?? -1, out, err }))
  })
}

// A link is a page, not a folder: only http(s) reaches `open`, so a tile can
// never hand it a file path or another scheme.
export function parseLinkOpen(payload = {}) {
  const raw = typeof payload.url === 'string' ? payload.url.trim() : ''
  if (!raw) throw new HttpError(400, 'Missing link url')

  let parsed
  try {
    parsed = new URL(raw)
  } catch {
    throw new HttpError(400, 'That is not a URL')
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new HttpError(400, 'Only http and https links can open')
  }

  const app =
    typeof payload.app === 'string' && payload.app.trim() ? payload.app.trim() : DEFAULT_APP
  if (!LINK_APPS.includes(app)) {
    throw new HttpError(400, `${app} is not an app this board can open`)
  }

  return { url: parsed.toString(), app }
}

export function createLinks({ launch = run, bin = '/usr/bin/open' } = {}) {
  async function open(payload) {
    const target = parseLinkOpen(payload)
    const result = await launch(bin, ['-a', target.app, target.url])
    if (result.code !== 0) {
      const reason = (result.err || result.out).trim().split('\n')[0]
      throw new HttpError(500, reason || `${target.app} did not open`)
    }
    return { ok: true, ...target }
  }

  return { open }
}
