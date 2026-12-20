import assert from 'node:assert/strict'
import test from 'node:test'
import {
  filterCatalog,
  findPreset,
  formatDimensions,
  makeCustomPreset,
  normalizeCatalog,
} from './schema.js'

const raw = {
  version: 1,
  groups: [
    {
      id: 'phones',
      label: 'Phones',
      icon: 'phone',
      defaults: { mobile: true, dpr: 3 },
      presets: [
        {
          id: 'iphone-17',
          label: 'iPhone 17',
          width: 402,
          height: 874,
          platform: 'ios',
          aliases: ['17 pro'],
        },
        {
          id: 'iphone-se',
          label: 'iPhone SE',
          width: 375,
          height: 667,
          dpr: 2,
        },
      ],
    },
    {
      id: 'desktops',
      label: 'Desktops',
      icon: 'monitor',
      presets: [{ id: 'fhd', label: '1920 × 1080', width: 1920, height: 1080 }],
    },
  ],
}

test('normalizeCatalog applies group defaults and keeps order', () => {
  const catalog = normalizeCatalog(raw)
  assert.deepEqual(catalog.errors, [])
  assert.equal(catalog.groups.length, 2)
  const [phones, desktops] = catalog.groups
  assert.equal(phones.presets[0].mobile, true)
  assert.equal(phones.presets[0].dpr, 3)
  assert.equal(phones.presets[1].dpr, 2)
  assert.equal(phones.presets[1].platform, 'none')
  assert.equal(desktops.presets[0].mobile, false)
  assert.equal(desktops.presets[0].dpr, 1)
})

test('normalizeCatalog drops invalid entries and reports them', () => {
  const catalog = normalizeCatalog({
    groups: [
      {
        label: 'Broken',
        presets: [
          { label: 'No width' },
          { label: 'Bad height', width: 100, height: -1 },
          { label: 'Fine', width: 100 },
        ],
      },
    ],
  })
  assert.equal(catalog.groups.length, 1)
  assert.equal(catalog.groups[0].presets.length, 1)
  assert.equal(catalog.errors.length, 2)
})

test('normalizeCatalog rejects a missing groups array', () => {
  const catalog = normalizeCatalog({})
  assert.equal(catalog.groups.length, 0)
  assert.match(catalog.errors[0], /groups/)
})

test('normalizeCatalog handles duplicate ids', () => {
  const catalog = normalizeCatalog({
    groups: [
      {
        label: 'Phones',
        presets: [
          { id: 'same', label: 'A', width: 1 },
          { id: 'same', label: 'B', width: 2 },
        ],
      },
    ],
  })
  assert.equal(catalog.groups[0].presets[1].id, 'same-2')
  assert.match(catalog.errors[0], /Duplicate preset id/)
})

test('findPreset skips hidden entries', () => {
  const catalog = normalizeCatalog({
    groups: [
      {
        label: 'Phones',
        presets: [
          { id: 'a', label: 'A', width: 1 },
          { id: 'b', label: 'B', width: 2, hidden: true },
        ],
      },
    ],
  })
  assert.ok(findPreset(catalog, 'a'))
  assert.equal(findPreset(catalog, 'b'), null)
})

test('filterCatalog searches labels, aliases, dimensions and groups', () => {
  const catalog = normalizeCatalog(raw)
  assert.equal(filterCatalog(catalog.groups, '17 pro')[0].presets[0].id, 'iphone-17')
  assert.equal(filterCatalog(catalog.groups, '402')[0].presets[0].id, 'iphone-17')
  assert.equal(filterCatalog(catalog.groups, 'desktop')[0].id, 'desktops')
  assert.equal(filterCatalog(catalog.groups, 'phone')[0].presets.length, 2)
  assert.equal(filterCatalog(catalog.groups, 'nothing').length, 0)
})

test('formatDimensions and makeCustomPreset', () => {
  assert.equal(
    formatDimensions({ width: 402, height: 874 }),
    '402 × 874',
  )
  const preset = makeCustomPreset({
    width: 390,
    height: null,
    dpr: 2,
    mobile: true,
  })
  assert.equal(preset.width, 390)
  assert.equal(preset.height, null)
  assert.equal(preset.custom, true)
  assert.match(preset.label, /390/)
  assert.throws(() => makeCustomPreset({ width: 0 }), /Width/)
  assert.throws(() => makeCustomPreset({ width: 390, height: -2 }), /Height/)
})
