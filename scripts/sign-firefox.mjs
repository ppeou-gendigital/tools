// Signs the Firefox build on AMO so release Firefox will install it.
//
// Needs AMO API credentials in WEB_EXT_API_KEY / WEB_EXT_API_SECRET, created at
// https://addons.mozilla.org/developers/addon/api/key/. Unlisted keeps the
// add-on out of AMO's public listing: you get a signed .xpi for self-install.
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '..')
const source = resolve(root, 'dist-firefox')

if (!existsSync(source)) {
  console.error('dist-firefox is missing. Run `npm run build:firefox` first.')
  process.exit(1)
}

if (!process.env.WEB_EXT_API_KEY || !process.env.WEB_EXT_API_SECRET) {
  console.error('AMO credentials are missing.')
  console.error('')
  console.error('Create a key at https://addons.mozilla.org/developers/addon/api/key/')
  console.error('then run this with WEB_EXT_API_KEY and WEB_EXT_API_SECRET set.')
  process.exit(1)
}

const version = JSON.parse(
  readFileSync(resolve(source, 'manifest.json'), 'utf8'),
).version

console.log(`Signing Local Ops ${version} on AMO (unlisted)…`)

const result = spawnSync(
  'npx',
  [
    '--yes',
    'web-ext@latest',
    'sign',
    '--source-dir',
    source,
    '--artifacts-dir',
    resolve(root, 'artifacts'),
    '--channel',
    'unlisted',
  ],
  { cwd: root, stdio: 'inherit' },
)

if (result.error) {
  console.error(`Could not run web-ext: ${result.error.message}`)
  process.exit(1)
}

if (result.status !== 0) {
  console.error('')
  console.error('Signing failed. AMO rejects a version it has already signed:')
  console.error('bump "version" in manifest.json, then run this again.')
  process.exit(result.status ?? 1)
}

console.log('')
console.log('Signed package is in artifacts/. Drag the .xpi onto Firefox to install.')
