import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import test from 'node:test'
import {
  BROWSERS,
  browserFromEnv,
  buildManifest,
  crxBrowser,
  outputDir,
} from './manifest.mjs'

const base = JSON.parse(
  readFileSync(new URL('../manifest.json', import.meta.url), 'utf8'),
)

test('chrome keeps the manifest exactly as written', () => {
  const manifest = buildManifest(base, 'chrome')
  assert.equal(manifest, base)
  assert.ok(manifest.permissions.includes('debugger'))
  assert.equal(manifest.background.service_worker, 'src/sw.js')
})

test('firefox drops the debugger, adds scripting, and uses an event page', () => {
  const manifest = buildManifest(base, 'firefox')
  assert.equal(manifest.permissions.includes('debugger'), false)
  assert.ok(manifest.permissions.includes('scripting'))
  assert.deepEqual(manifest.background, {
    scripts: ['src/sw.js'],
    type: 'module',
  })
  assert.equal(manifest.background.service_worker, undefined)
  assert.equal(
    manifest.browser_specific_settings.gecko.id,
    'local-ops@pisethdev.local',
  )
  assert.equal(manifest.browser_specific_settings.gecko.strict_min_version, '140.0')
  assert.deepEqual(
    manifest.browser_specific_settings.gecko.data_collection_permissions,
    { required: ['none'] },
  )
})

test('safari takes the event page but no gecko settings', () => {
  const manifest = buildManifest(base, 'safari')
  assert.equal(manifest.permissions.includes('debugger'), false)
  assert.ok(manifest.permissions.includes('scripting'))
  assert.deepEqual(manifest.background.scripts, ['src/sw.js'])
  assert.equal(manifest.browser_specific_settings, undefined)
})

test('builds never mutate the source manifest', () => {
  buildManifest(base, 'firefox')
  assert.ok(base.permissions.includes('debugger'))
  assert.equal(base.background.service_worker, 'src/sw.js')
})

test('each host gets the icon sizes it actually draws', () => {
  const firefox = buildManifest(base, 'firefox')
  assert.deepEqual(Object.keys(firefox.icons), ['16', '32', '48', '64', '128'])
  assert.deepEqual(firefox.action.default_icon, firefox.icons)

  const safari = buildManifest(base, 'safari')
  // 19 and 38 are Safari's toolbar slots at 1x and 2x.
  assert.ok(safari.icons[19], 'safari 19px toolbar icon')
  assert.ok(safari.icons[38], 'safari 38px toolbar icon')
  assert.deepEqual(safari.action.default_icon, safari.icons)

  assert.deepEqual(Object.keys(buildManifest(base, 'chrome').icons), [
    '16',
    '32',
    '48',
    '128',
  ])
})

test('every icon a target names exists in public/icons', () => {
  for (const browser of BROWSERS) {
    const icons = buildManifest(base, browser).action.default_icon
    for (const path of Object.values(icons)) {
      assert.ok(
        existsSync(new URL(`../public/${path}`, import.meta.url)),
        `${browser} names a missing ${path}`,
      )
    }
  }
})

test('targets map to their own output folder', () => {
  assert.equal(outputDir('chrome'), 'dist')
  assert.equal(outputDir('firefox'), 'dist-firefox')
  assert.equal(outputDir('safari'), 'dist-safari')
})

test('an unknown BROWSER value falls back to chrome', () => {
  assert.equal(browserFromEnv(undefined), 'chrome')
  assert.equal(browserFromEnv('webkit'), 'chrome')
  assert.equal(crxBrowser('safari'), 'firefox')
  assert.equal(crxBrowser('chrome'), 'chrome')
})
