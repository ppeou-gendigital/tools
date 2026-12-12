import { readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { buildBundles, STUDIO } from './build.mjs'

const TEMPLATES = resolve(STUDIO, '..', 'layout-grid-helpers', 'templates')

async function readCommitted(name) {
  try {
    return await readFile(join(TEMPLATES, name), 'utf8')
  } catch {
    return null
  }
}

const { js, css } = await buildBundles({ emit: false })
const committedJs = await readCommitted('studio.bundle.js')
const committedCss = await readCommitted('studio.bundle.css')

let stale = false
if (committedJs !== js) {
  console.error('stale: templates/studio.bundle.js does not match src/')
  stale = true
}
if (committedCss !== css) {
  console.error('stale: templates/studio.bundle.css does not match src/')
  stale = true
}

if (stale) {
  console.error('run: npm --prefix studio run build')
  process.exit(1)
}

console.log('studio bundle is current')
