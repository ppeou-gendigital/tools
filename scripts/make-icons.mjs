#!/usr/bin/env node
// Regenerate the PNG icons from public/icons/icon.svg.
//
// One 1024px render is taken with headless Chrome and every size is downsampled
// from it with `sips`. Rendering per size was flaky: some screenshots captured
// the page before it painted, leaving blank or cropped toolbar icons.
//
// The maskable variant is drawn on a solid background at 62% so the artwork
// stays inside the safe zone.
//
// macOS only (uses Chrome and sips). Override the browser with CHROME_BIN.

import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const ICON_SVG = join(ROOT, 'public/icons/icon.svg')
const CHROME = process.env.CHROME_BIN ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const SIZES = [16, 32, 48, 128]
const WEB_SIZES = [192, 512]
const MASKABLE_BACKGROUND = '#16171a'
const MASTER = 1024

const dir = mkdtempSync(join(tmpdir(), 'notatnik-icon-'))

// Chrome builds the macOS app icon by flattening the manifest icon onto
// background_color, so a transparent plate becomes a dark frame around the
// artwork in the Dock. The web icons are therefore a full-bleed, unrounded
// plate: nothing to flatten onto.
function fullBleed(source) {
  return source
    .replace(/<rect x="1" y="1" width="30" height="30" rx="7"/, '<rect x="0" y="0" width="32" height="32"')
}

function renderMaster({ name, background = 'transparent', scale = 1, source = null }) {
  let svgPath = ICON_SVG
  if (source) {
    svgPath = join(dir, `${name}.svg`)
    writeFileSync(svgPath, source)
  }
  const inner = Math.round(MASTER * scale)
  const htmlPath = join(dir, `${name}.html`)
  const shotPath = join(dir, `${name}.png`)

  writeFileSync(
    htmlPath,
    `<!doctype html><style>
       html,body{margin:0;width:${MASTER}px;height:${MASTER}px;overflow:hidden;background:${background}}
       body{display:flex;align-items:center;justify-content:center}
       img{display:block;width:${inner}px;height:${inner}px}
     </style><img src="file://${svgPath}" alt="">`,
  )

  execFileSync(
    CHROME,
    [
      '--headless=new',
      '--disable-gpu',
      '--no-first-run',
      '--no-default-browser-check',
      '--hide-scrollbars',
      '--force-device-scale-factor=1',
      '--run-all-compositor-stages-before-draw',
      '--virtual-time-budget=3000',
      `--user-data-dir=${join(dir, 'profile')}`,
      `--default-background-color=${background === 'transparent' ? '00000000' : background.slice(1)}`,
      `--window-size=${MASTER},${MASTER}`,
      `--screenshot=${shotPath}`,
      `file://${htmlPath}`,
    ],
    { stdio: 'ignore' },
  )

  return shotPath
}

function downscale(master, size, outPath) {
  execFileSync('sips', ['-z', String(size), String(size), master, '--out', outPath], {
    stdio: 'ignore',
  })
  console.log(`${outPath}  (${MASTER}px master -> ${size}px)`)
}

try {
  const source = readFileSync(ICON_SVG, 'utf8')
  const plain = renderMaster({ name: 'master' })
  const bleed = renderMaster({ name: 'master-bleed', source: fullBleed(source) })
  const maskable = renderMaster({
    name: 'master-maskable',
    background: MASKABLE_BACKGROUND,
    scale: 0.62,
  })

  for (const size of SIZES) {
    downscale(plain, size, join(ROOT, `public/icons/icon-${size}.png`))
  }
  for (const size of WEB_SIZES) {
    downscale(bleed, size, join(ROOT, `public-web/icons/icon-${size}.png`))
  }
  downscale(maskable, 512, join(ROOT, 'public-web/icons/icon-512-maskable.png'))
} finally {
  rmSync(dir, { recursive: true, force: true })
}
