#!/usr/bin/env node
// Regenerate the toolbar PNGs from public/icons/icon.svg.
//
// Chrome renders whatever raster it is given, so each size is drawn at 4x in
// headless Chrome (transparent background) and downsampled with `sips`. That
// supersampling is what keeps the 2px Tabler-style stroke smooth instead of
// jagged.
//
// macOS only (uses Chrome and sips). Override the browser with CHROME_BIN.

import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const ICON_SVG = join(ROOT, 'public/icons/icon.svg')
const CHROME = process.env.CHROME_BIN ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const SIZES = [16, 32, 48, 128]

const dir = mkdtempSync(join(tmpdir(), 'notatnik-icon-'))

try {
  for (const size of SIZES) {
    const render = size * 4
    const htmlPath = join(dir, `icon-${size}.html`)
    const shotPath = join(dir, `icon-${size}-${render}.png`)
    const outPath = join(ROOT, `public/icons/icon-${size}.png`)

    writeFileSync(
      htmlPath,
      `<!doctype html><style>
         html,body{margin:0;background:transparent;overflow:hidden}
         img{display:block;width:${render}px;height:${render}px}
       </style><img src="file://${ICON_SVG}" alt="">`,
    )

    execFileSync(
      CHROME,
      [
        '--headless=new',
        '--disable-gpu',
        '--no-first-run',
        '--no-default-browser-check',
        '--hide-scrollbars',
        `--user-data-dir=${join(dir, 'profile')}`,
        '--default-background-color=00000000',
        `--window-size=${render},${render}`,
        `--screenshot=${shotPath}`,
        `file://${htmlPath}`,
      ],
      { stdio: 'ignore' },
    )

    execFileSync('sips', ['-z', String(size), String(size), shotPath, '--out', outPath], {
      stdio: 'ignore',
    })
    console.log(`icon-${size}.png  (${render}px render -> ${size}px)`)
  }
} finally {
  rmSync(dir, { recursive: true, force: true })
}
