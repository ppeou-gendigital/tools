// Wraps the Firefox-shaped build in a Safari Web Extension Xcode project.
//
// The converter ships with Xcode, not with the Command Line Tools, so this
// script explains the missing step instead of failing with a raw xcrun error.
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '..')
const source = resolve(root, 'dist-safari')
const projectDir = resolve(root, 'safari')

if (!existsSync(source)) {
  console.error('dist-safari is missing. Run `npm run build:safari` first.')
  process.exit(1)
}

const found = spawnSync('xcrun', ['--find', 'safari-web-extension-converter'], {
  encoding: 'utf8',
})

if (found.status !== 0 || !found.stdout.trim()) {
  console.error('Safari Web Extension Converter is not available.')
  console.error('')
  console.error('It ships with Xcode, and this Mac is using the Command Line Tools:')
  console.error('  sudo xcode-select --switch /Applications/Xcode.app')
  console.error('  sudo xcodebuild -license accept')
  console.error('')
  console.error('Then run `npm run safari:project` again.')
  process.exit(1)
}

const args = [
  'safari-web-extension-converter',
  source,
  '--project-location',
  projectDir,
  '--app-name',
  'Local Ops',
  '--bundle-identifier',
  'com.localops.extension',
  '--macos-only',
  '--no-open',
  '--force',
]

console.log(`Running: xcrun ${args.join(' ')}`)
const result = spawnSync('xcrun', args, { stdio: 'inherit' })

if (result.error) {
  console.error(`Could not run the converter: ${result.error.message}`)
  process.exit(1)
}
process.exit(result.status ?? 0)
