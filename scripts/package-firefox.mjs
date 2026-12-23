// Zips dist-firefox into an upload-ready artifact for addons.mozilla.org.
// Signing itself happens on AMO (or with `web-ext sign` and API credentials),
// so no secret is needed to build the package.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '..')
const source = resolve(root, 'dist-firefox')
const outDir = resolve(root, 'artifacts')

if (!existsSync(source)) {
  console.error('dist-firefox is missing. Run `npm run build:firefox` first.')
  process.exit(1)
}

const manifest = JSON.parse(readFileSync(resolve(source, 'manifest.json'), 'utf8'))
const target = resolve(outDir, `local-ops-firefox-${manifest.version}.zip`)

mkdirSync(outDir, { recursive: true })
rmSync(target, { force: true })

const result = spawnSync(
  'zip',
  ['-r', '-X', target, '.', '-x', '*.DS_Store', '-x', '__MACOSX/*'],
  { cwd: source, stdio: 'pipe', encoding: 'utf8' },
)

if (result.error) {
  console.error(`Could not run zip: ${result.error.message}`)
  process.exit(1)
}
if (result.status !== 0) {
  console.error(result.stderr?.trim() || 'zip failed.')
  process.exit(result.status ?? 1)
}

console.log(`Firefox package: ${target}`)
console.log('Upload it at https://addons.mozilla.org/developers/ to sign it,')
console.log('or load dist-firefox from about:debugging for local testing.')
