#!/usr/bin/env node
// Regenerate the PNG icons from public/icons/icon.svg.
//
// Chrome renders whatever raster it is given, so each target is drawn at 4x in
// headless Chrome (transparent background) and downsampled with `sips`. That
// supersampling is what keeps the 2 px Tabler stroke smooth instead of jagged.
//
// The 16 px slot is an optical variant, not a straight scale: at that size the
// table grid merges into a blob, so the glyph is enlarged and its stroke
// thickened slightly. 32/48/128 and the web sizes keep the geometry from
// icon.svg.
//
// The maskable icon is drawn on a solid background at 62% so the artwork stays
// inside the safe zone.
//
// Rendering waits for the compositor (virtual time budget); a screenshot taken
// too early used to produce blank or cropped toolbar icons.
//
// macOS only (uses Chrome and sips). Override the browser with CHROME_BIN.

import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const ICON_SVG = join(ROOT, 'public/icons/icon.svg')
const CHROME = process.env.CHROME_BIN ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'

const BASE = { translate: 'translate(3.1 2.75)', scale: 'scale(0.733)', strokeWidth: 2 }
const SMALL = { translate: 'translate(1.8 1.5)', scale: 'scale(0.85)', strokeWidth: 2.4 }

const EXTENSION = [
  { size: 16, geometry: SMALL, dir: 'public/icons' },
  { size: 32, geometry: BASE, dir: 'public/icons' },
  { size: 48, geometry: BASE, dir: 'public/icons' },
  { size: 128, geometry: BASE, dir: 'public/icons' },
  { size: 32, geometry: BASE, dir: 'public-web/icons', bleed: true },
  { size: 192, geometry: BASE, dir: 'public-web/icons', bleed: true },
  { size: 512, geometry: BASE, dir: 'public-web/icons', bleed: true },
]

const MASKABLE = {
  size: 512,
  geometry: BASE,
  dir: 'public-web/icons',
  name: 'icon-512-maskable.png',
  background: '#16171a',
  scale: 0.62,
}

function renderSvg(source, geometry) {
  return source
    .replace(/transform="translate\([^)]*\) scale\([^)]*\)"/, `transform="${geometry.translate} ${geometry.scale}"`)
    .replace(/stroke-width="[^"]*"/, `stroke-width="${geometry.strokeWidth}"`)
}

// Chrome flattens the manifest icon onto background_color when it builds the
// macOS app icon, which turns a transparent rounded plate into a dark frame in
// the Dock. Web icons use a full-bleed, unrounded plate instead.
function fullBleed(source) {
  return source.replace(/<rect width="24" height="24" rx="5"/, '<rect width="24" height="24"')
}

const source = readFileSync(ICON_SVG, 'utf8')
const dir = mkdtempSync(join(tmpdir(), 'icon-build-'))

function render({ size, geometry, dir: targetDir, name = `icon-${size}.png`, background = null, scale = 1, bleed = false }) {
  const render = size * 4
  const inner = Math.round(render * scale)
  const svgPath = join(dir, `icon-${size}-${targetDir.replace(/\W/g, '')}.svg`)
  const htmlPath = join(dir, `icon-${size}-${targetDir.replace(/\W/g, '')}-${scale}.html`)
  const shotPath = join(dir, `icon-${size}-${targetDir.replace(/\W/g, '')}-${scale}.png`)
  const outDir = join(ROOT, targetDir)
  const outPath = join(outDir, name)

  mkdirSync(outDir, { recursive: true })
  writeFileSync(svgPath, bleed ? fullBleed(renderSvg(source, geometry)) : renderSvg(source, geometry))
  writeFileSync(
    htmlPath,
    `<!doctype html><style>
       html,body{margin:0;width:${render}px;height:${render}px;overflow:hidden;background:${background ?? 'transparent'}}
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
      `--default-background-color=${background ? background.slice(1) : '00000000'}`,
      `--window-size=${render},${render}`,
      `--screenshot=${shotPath}`,
      `file://${htmlPath}`,
    ],
    { stdio: 'ignore' },
  )

  execFileSync('sips', ['-z', String(size), String(size), shotPath, '--out', outPath], { stdio: 'ignore' })
  console.log(`${targetDir}/${name}  (${render}px render -> ${size}px)`)
}

try {
  for (const target of EXTENSION) render(target)
  render(MASKABLE)
} finally {
  rmSync(dir, { recursive: true, force: true })
}
