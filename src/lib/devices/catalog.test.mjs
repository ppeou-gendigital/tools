import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { normalizeCatalog } from './schema.js'

const raw = JSON.parse(
  readFileSync(new URL('../../../public/devices.json', import.meta.url), 'utf8'),
)

test('the shipped catalog carries the four breakpoint widths', () => {
  const catalog = normalizeCatalog(raw)
  assert.deepEqual(catalog.errors, [])

  const group = catalog.groups.find((entry) => entry.id === 'device-sizes')
  assert.ok(group, 'device-sizes group')
  assert.equal(group.label, 'Device sizes')
  assert.equal(group.collapsed, false)
  assert.deepEqual(
    group.presets.map((preset) => [preset.width, preset.height]),
    [
      [375, 812],
      [768, 1024],
      [1024, 768],
      [1440, 900],
    ],
  )

  for (const preset of group.presets) {
    assert.equal(preset.dpr, 1, `${preset.id} dpr`)
    assert.equal(preset.mobile, false, `${preset.id} mobile`)
    assert.equal(preset.platform, 'none', `${preset.id} platform`)
  }
})

test('the breakpoint presets keep the catalog ids unique', () => {
  const catalog = normalizeCatalog(raw)
  const ids = catalog.groups.flatMap((group) =>
    group.presets.map((preset) => preset.id),
  )
  assert.equal(new Set(ids).size, ids.length)
})
