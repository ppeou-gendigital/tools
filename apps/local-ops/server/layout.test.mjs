import test from 'node:test'
import assert from 'node:assert/strict'
import { writeFileSync, mkdirSync, mkdtempSync, realpathSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { defaultLayout, loadLayout, resolveLayout, SERVICE_FACES } from './layout.mjs'
import { projectId } from './projects.mjs'

const registry = {
  services: [
    { id: 'aem-author', label: 'AEM Author', category: 'AEM' },
    { id: 'aem-publish', label: 'AEM Publish', category: 'AEM' },
  ],
  launchers: [
    { id: 'chrome-dev', label: 'Chrome', category: 'Browsers' },
    { id: 'opera', label: 'Opera', category: 'Browsers' },
  ],
  actions: [{ id: 'demo-etl', label: 'Run ETL (demo)', category: 'Actions' }],
}

function layout(raw) {
  return resolveLayout(raw, registry)
}

test('a bare service ref expands to the six standard faces', () => {
  const { lanes, warnings } = layout({
    lanes: [{ id: 'aem', items: ['author'] }],
    groups: { author: { name: 'Author', tiles: ['service/aem-author'] } },
  })

  assert.deepEqual(warnings, [])
  const [group] = lanes[0].items
  assert.equal(group.kind, 'group')
  assert.equal(group.name, 'Author')
  assert.deepEqual(
    group.tiles.map((tile) => tile.face),
    SERVICE_FACES,
  )
  assert.deepEqual(
    group.tiles.map((tile) => tile.size),
    ['2x2', '1x1', '1x1', '1x1', '1x1', '4x2'],
  )
  assert.equal(group.tiles[0].label, 'AEM Author')
  assert.equal(group.tiles[1].op, 'start')
  assert.equal(group.tiles[4].op, null)
})

test('an explicit face list keeps its written order', () => {
  const { lanes } = layout({
    lanes: [{ id: 'aem', items: ['logs'] }],
    groups: { logs: { tiles: ['service/aem-author:log,status'] } },
  })

  const [group] = lanes[0].items
  assert.deepEqual(
    group.tiles.map((tile) => tile.ref),
    ['service/aem-author:log', 'service/aem-author:status'],
  )
})

test('an unknown face is dropped and reported, the rest survive', () => {
  const { lanes, warnings } = layout({
    lanes: [{ id: 'aem', items: ['g'] }],
    groups: { g: { tiles: ['service/aem-author:status,explode'] } },
  })

  assert.equal(lanes[0].items[0].tiles.length, 1)
  assert.match(warnings[0].message, /explode/)
})

test('an unknown service drops the ref and warns', () => {
  const { lanes, warnings } = layout({
    lanes: [{ id: 'aem', items: ['g'] }],
    groups: { g: { tiles: ['service/not-there', 'launcher/opera'] } },
  })

  assert.deepEqual(
    lanes[0].items[0].tiles.map((tile) => tile.ref),
    ['launcher/opera'],
  )
  assert.equal(warnings[0].code, 'unknown-tile')
})

test('lanes take group ids, bare tiles, or both', () => {
  const { lanes, warnings } = layout({
    lanes: [
      {
        id: 'mixed',
        name: 'Mixed',
        items: ['browsers', { tile: 'action/demo-etl' }],
      },
    ],
    groups: { browsers: { name: 'Browsers', tiles: ['launcher/chrome-dev'] } },
  })

  assert.deepEqual(warnings, [])
  assert.equal(lanes[0].name, 'Mixed')
  assert.equal(lanes[0].items[0].kind, 'group')
  assert.equal(lanes[0].items[1].kind, 'tile')
  assert.equal(lanes[0].items[1].tiles[0].size, '4x2')
})

test('names are optional on lanes and groups', () => {
  const { lanes } = layout({
    lanes: [{ id: 'plain', items: ['g'] }],
    groups: { g: { tiles: ['launcher/opera'] } },
  })

  assert.equal(lanes[0].name, null)
  assert.equal(lanes[0].items[0].name, null)
})

test('a group can be referenced from two lanes', () => {
  const { lanes, warnings } = layout({
    lanes: [
      { id: 'one', items: ['browsers'] },
      { id: 'two', items: ['browsers'] },
    ],
    groups: { browsers: { tiles: ['launcher/opera'] } },
  })

  assert.deepEqual(warnings, [])
  assert.deepEqual(
    lanes.map((lane) => lane.items[0].id),
    ['browsers', 'browsers'],
  )
})

test('a duplicate group in one lane keeps the first and warns', () => {
  const { lanes, warnings } = layout({
    lanes: [{ id: 'one', items: ['browsers', 'browsers'] }],
    groups: { browsers: { tiles: ['launcher/opera'] } },
  })

  assert.equal(lanes[0].items.length, 1)
  assert.equal(warnings[0].code, 'duplicate-item')
})

test('unknown groups and duplicate lane ids are reported, not fatal', () => {
  const { lanes, warnings } = layout({
    lanes: [
      { id: 'a', items: ['browsers', 'ghost'] },
      { id: 'a', items: ['browsers'] },
    ],
    groups: { browsers: { tiles: ['launcher/opera'] } },
  })

  assert.equal(lanes.length, 1)
  assert.deepEqual(
    warnings.map((entry) => entry.code),
    ['unknown-group', 'duplicate-lane'],
  )
})

test('an empty lane is kept', () => {
  const { lanes } = layout({ lanes: [{ id: 'empty', items: [] }], groups: {} })
  assert.deepEqual(lanes, [{ id: 'empty', name: null, items: [] }])
})

test('a repeated face in one group appears once', () => {
  const { lanes } = layout({
    lanes: [{ id: 'g', items: ['g'] }],
    groups: { g: { tiles: ['service/aem-author:log', 'service/aem-author:log'] } },
  })

  assert.equal(lanes[0].items[0].tiles.length, 1)
})

test('a project ref resolves to a 1x1 tile for a real folder and opener', () => {
  const dir = mkdtempSync(join(tmpdir(), 'board-project-'))
  const { lanes, warnings } = layout({
    lanes: [{ id: 'tools', items: ['projects'] }],
    groups: { projects: { name: 'Projects', tiles: [`project/${dir}:paseo`] } },
  })

  assert.deepEqual(warnings, [])
  const [tile] = lanes[0].items[0].tiles
  const real = realpathSync.native(dir)
  assert.equal(tile.kind, 'project')
  assert.equal(tile.id, projectId(real))
  assert.equal(tile.path, real)
  assert.equal(tile.label, basename(real))
  assert.equal(tile.opener, 'paseo')
  assert.equal(tile.openerLabel, 'Paseo')
  assert.equal(tile.size, '2x2')
  assert.equal(tile.category, 'Projects')
})

test('a project ref expands ~ against the given home', () => {
  const home = mkdtempSync(join(tmpdir(), 'board-home-'))
  const folder = join(home, 'codes', 'demo')
  mkdirSync(folder, { recursive: true })

  const { lanes, warnings } = resolveLayout(
    {
      lanes: [{ id: 'tools', items: ['projects'] }],
      groups: { projects: { tiles: ['project/~/codes/demo:paseo'] } },
    },
    registry,
    { home },
  )

  assert.deepEqual(warnings, [])
  const [tile] = lanes[0].items[0].tiles
  assert.equal(tile.path, realpathSync.native(folder))
  assert.equal(tile.label, 'demo')
  assert.equal(tile.ref, 'project/~/codes/demo:paseo')
})

test('a project ref without an opener, or with two, is rejected', () => {
  const dir = mkdtempSync(join(tmpdir(), 'board-project-'))

  const missing = layout({
    lanes: [{ id: 'p', items: [{ tile: `project/${dir}` }] }],
  })
  assert.deepEqual(missing.lanes[0].items, [])
  assert.match(missing.warnings[0].message, /needs an opener/)

  const two = layout({
    lanes: [{ id: 'p', items: [{ tile: `project/${dir}:paseo,vscode` }] }],
  })
  assert.deepEqual(two.lanes[0].items, [])
  assert.match(two.warnings[0].message, /one opener/)
})

test('an unknown opener keeps the folder off the board and says why', () => {
  const dir = mkdtempSync(join(tmpdir(), 'board-project-'))
  const { lanes, warnings } = layout({
    lanes: [{ id: 'p', items: [{ tile: `project/${dir}:nope` }] }],
  })

  assert.deepEqual(lanes[0].items, [])
  assert.equal(warnings[0].code, 'unknown-opener')
  assert.match(warnings[0].message, /nope/)
})

test('a missing folder or a plain file is reported, not rendered', () => {
  const dir = mkdtempSync(join(tmpdir(), 'board-project-'))
  const missing = layout({
    lanes: [{ id: 'p', items: [{ tile: `project/${join(dir, 'gone')}:paseo` }] }],
  })
  assert.deepEqual(missing.lanes[0].items, [])
  assert.equal(missing.warnings[0].code, 'unknown-project')

  const file = join(dir, 'notes.txt')
  writeFileSync(file, 'hi')
  const notAFolder = layout({
    lanes: [{ id: 'p', items: [{ tile: `project/${file}:paseo` }] }],
  })
  assert.deepEqual(notAFolder.lanes[0].items, [])
  assert.equal(notAFolder.warnings[0].code, 'bad-tile')
  assert.match(notAFolder.warnings[0].message, /not a folder/)
})

test('a relative project path is refused', () => {
  const { lanes, warnings } = layout({
    lanes: [{ id: 'p', items: [{ tile: 'project/codes/demo:paseo' }] }],
  })

  assert.deepEqual(lanes[0].items, [])
  assert.equal(warnings[0].code, 'bad-tile')
  assert.match(warnings[0].message, /absolute/)
})

test('a malformed layout resolves to nothing with a warning', () => {
  assert.deepEqual(resolveLayout(null, registry).lanes, [])
  assert.equal(resolveLayout({ lanes: 'nope' }, registry).lanes.length, 0)
})

test('the default board covers every configured thing', () => {
  const { lanes, warnings } = resolveLayout(defaultLayout(registry), registry)

  assert.deepEqual(warnings, [])
  assert.deepEqual(
    lanes.map((lane) => lane.id),
    ['service-aem-author', 'service-aem-publish', 'browsers', 'jobs'],
  )
  assert.equal(lanes[2].items[0].tiles.length, 2)
})

test('loadLayout reads the file, and falls back when it is missing', () => {
  const dir = mkdtempSync(join(tmpdir(), 'layout-'))
  const file = join(dir, 'layout.json')
  writeFileSync(file, JSON.stringify({ lanes: [{ id: 'only', items: ['g'] }], groups: { g: { tiles: ['launcher/opera'] } } }))

  const fromFile = loadLayout(registry, { file })
  assert.equal(fromFile.source, 'file')
  assert.deepEqual(fromFile.warnings, [])
  assert.deepEqual(fromFile.lanes.map((lane) => lane.id), ['only'])

  const missing = loadLayout(registry, { file: join(dir, 'absent.json') })
  assert.equal(missing.source, 'default')
  assert.equal(missing.warnings[0].code, 'missing-layout')
  assert.equal(missing.lanes.length, 4)

  writeFileSync(file, '{ not json')
  const broken = loadLayout(registry, { file })
  assert.equal(broken.source, 'default')
  assert.equal(broken.warnings[0].code, 'bad-layout')
})
