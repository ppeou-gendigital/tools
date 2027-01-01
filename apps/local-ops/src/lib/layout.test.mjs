import test from 'node:test'
import assert from 'node:assert/strict'
import {
  entityFor,
  filterLayout,
  laneHeadVisible,
  layoutCategories,
  layoutFromState,
  tileSize,
  tilesOf,
} from './layout.js'

const tile = (id, category, extra = {}) => ({
  ref: `launcher/${id}`,
  kind: 'launcher',
  id,
  size: '1x1',
  label: id,
  category,
  ...extra,
})

const state = {
  services: [{ id: 'aem-author', label: 'AEM Author', category: 'AEM' }],
  launchers: [{ id: 'chrome-dev', label: 'Chrome', category: 'Browsers' }],
  actions: [{ id: 'demo-etl', label: 'Run ETL', category: 'Actions' }],
  layout: {
    source: 'file',
    warnings: [],
    lanes: [
      {
        id: 'aem',
        name: 'AEM',
        items: [
          {
            kind: 'group',
            id: 'author',
            name: 'Author',
            tiles: [
              tile('status', 'AEM', { size: '2x2', kind: 'service', face: 'status' }),
              tile('log', 'AEM', { size: '4x2', kind: 'service', face: 'log' }),
            ],
          },
        ],
      },
      {
        id: 'browsers',
        name: 'Browsers',
        items: [{ kind: 'group', id: 'browsers', tiles: [tile('chrome-dev', 'Browsers')] }],
      },
      {
        id: 'jobs',
        items: [{ kind: 'tile', tiles: [tile('demo-etl', 'Actions', { kind: 'action', size: '4x2' })] }],
      },
    ],
  },
}

test('an authored layout passes through unchanged', () => {
  const layout = layoutFromState(state)
  assert.equal(layout.source, 'file')
  assert.deepEqual(layout.lanes.map((lane) => lane.id), ['aem', 'browsers', 'jobs'])
})

test('a payload without a layout falls back to one lane per thing', () => {
  const { services, launchers, actions } = state
  const layout = layoutFromState({ services, launchers, actions })

  assert.equal(layout.source, 'derived')
  assert.deepEqual(layout.lanes.map((lane) => lane.id), [
    'service-aem-author',
    'browsers',
    'jobs',
  ])
  assert.equal(layout.lanes[0].items[0].tiles.length, 6)
  assert.equal(layout.lanes[0].items[0].tiles[5].size, '4x2')
})

test('categories come from tiles in layout order, once each', () => {
  assert.deepEqual(layoutCategories(state.layout.lanes), ['AEM', 'Browsers', 'Actions'])
})

test('no selection keeps every tile', () => {
  const result = filterLayout(state.layout.lanes, [])
  assert.equal(result.shown, result.total)
  assert.equal(result.empty, false)
  assert.equal(result.lanes.length, 3)
})

test('the filter trims tiles inside a group and keeps the group', () => {
  const lanes = [
    {
      id: 'mixed',
      name: 'Mixed',
      items: [
        {
          kind: 'group',
          id: 'g',
          name: 'G',
          tiles: [tile('a', 'AEM'), tile('b', 'Browsers')],
        },
      ],
    },
  ]

  const result = filterLayout(lanes, ['AEM'])
  assert.equal(result.lanes[0].items[0].tiles.length, 1)
  assert.equal(result.lanes[0].items[0].tiles[0].id, 'a')
  assert.equal(result.shown, 1)
  assert.equal(result.total, 2)
})

test('a lane with nothing left disappears; bare tile items filter too', () => {
  const lanes = [
    { id: 'aem', name: 'AEM', items: [{ kind: 'group', id: 'g', tiles: [tile('a', 'AEM')] }] },
    { id: 'jobs', items: [{ kind: 'tile', tiles: [tile('j', 'Actions')] }] },
  ]

  const result = filterLayout(lanes, ['AEM'])
  assert.deepEqual(result.lanes.map((lane) => lane.id), ['aem'])
  assert.equal(result.empty, false)
})

test('a selection that matches nothing reports empty', () => {
  const result = filterLayout(state.layout.lanes, ['Nope'])
  assert.equal(result.lanes.length, 0)
  assert.equal(result.shown, 0)
  assert.equal(result.empty, true)
})

test('entityFor finds the live record by kind', () => {
  assert.equal(entityFor(state, { kind: 'service', id: 'aem-author' }).label, 'AEM Author')
  assert.equal(entityFor(state, { kind: 'launcher', id: 'chrome-dev' }).label, 'Chrome')
  assert.equal(entityFor(state, { kind: 'action', id: 'demo-etl' }).label, 'Run ETL')
  assert.equal(entityFor(state, { kind: 'action', id: 'gone' }), null)
  assert.equal(entityFor(state, null), null)
})

test('a project tile is its own record', () => {
  const project = { kind: 'project', id: 'prj_x', path: '/tmp/app', opener: 'paseo' }
  assert.equal(entityFor(state, project), project)
})

test('footprints map onto the tile size words', () => {
  assert.equal(tileSize('xs'), 'xs')
  assert.equal(tileSize('1x1'), 'small')
  assert.equal(tileSize('2x2'), 'medium')
  assert.equal(tileSize('4x2'), 'wide')
})

test('a lane head line is only reserved when a lane is named', () => {
  assert.equal(laneHeadVisible([{ id: 'a', name: null }]), false)
  assert.equal(laneHeadVisible([{ id: 'a', name: 'AEM' }]), true)
  assert.equal(laneHeadVisible([]), false)
})

test('tilesOf flattens groups and bare tile items', () => {
  assert.equal(tilesOf(state.layout.lanes[0]).length, 2)
  assert.equal(tilesOf(state.layout.lanes[2]).length, 1)
  assert.equal(tilesOf(null).length, 0)
})
