import test from 'node:test'
import assert from 'node:assert/strict'
import {
  filterProjects,
  markerLookup,
  openerFor,
  rankForProject,
  rootOptions,
  shouldRemember,
} from './projects.js'

const openers = [
  { id: 'vscode', label: 'VS Code', available: true },
  { id: 'intellij', label: 'IntelliJ IDEA', available: true },
  { id: 'xcode', label: 'Xcode', available: false },
  { id: 'finder', label: 'Finder', available: true },
]

const project = {
  id: 'prj_a',
  name: 'aics-primary',
  path: '/Users/me/codes/aics/aics-primary',
  relPath: 'aics/aics-primary',
  rootId: '/Users/me/codes',
  included: false,
  markers: ['git', 'idea'],
  openers: ['intellij', 'xcode', 'vscode', 'finder'],
  git: { branch: 'feature/tree', dirty: true },
}

test('rankForProject keeps the server order and drops unavailable apps', () => {
  assert.deepEqual(
    rankForProject(project, openers).map((opener) => opener.id),
    ['intellij', 'vscode', 'finder'],
  )
})

test('rankForProject appends an app the cached ranking never saw', () => {
  const extra = [...openers, { id: 'zed', label: 'Zed', available: true }]
  assert.deepEqual(
    rankForProject({ ...project, openers: ['intellij'] }, extra).map((opener) => opener.id),
    ['intellij', 'vscode', 'finder', 'zed'],
  )
})

test('openerFor prefers the remembered app, then the top fit', () => {
  assert.equal(openerFor(project, openers, 'vscode').id, 'vscode')
  assert.equal(openerFor(project, openers, 'xcode').id, 'intellij')
  assert.equal(openerFor(project, openers, null).id, 'intellij')
  assert.equal(openerFor(project, openers.filter((opener) => !opener.available), null), null)
})

test('Finder and Terminal are never the remembered default', () => {
  assert.equal(shouldRemember('vscode'), true)
  assert.equal(shouldRemember('finder'), false)
  assert.equal(shouldRemember('terminal'), false)
  assert.equal(shouldRemember(null), false)
})

test('filterProjects matches name, path, branch, and root', () => {
  const other = {
    ...project,
    id: 'prj_b',
    name: 'notes',
    path: '/Users/me/codes/i/notes',
    relPath: 'i/notes',
    rootId: '/Users/me/work',
    included: true,
    git: null,
  }
  const projects = [project, other]

  assert.deepEqual(filterProjects(projects, { query: 'tree' }).map((entry) => entry.name), ['aics-primary'])
  assert.deepEqual(filterProjects(projects, { query: 'aics/' }).map((entry) => entry.name), ['aics-primary'])
  assert.deepEqual(filterProjects(projects, { query: 'PRIMARY' }).map((entry) => entry.name), ['aics-primary'])
  assert.deepEqual(filterProjects(projects, { root: '/Users/me/work' }).map((entry) => entry.name), ['notes'])
  assert.deepEqual(filterProjects(projects, { root: 'included' }).map((entry) => entry.name), ['notes'])
  assert.deepEqual(filterProjects(projects, { query: 'missing' }), [])
  assert.equal(filterProjects(projects).length, 2)
})

test('rootOptions lists live roots and an Included bucket when needed', () => {
  const view = {
    roots: [
      { path: '/a', label: '~/a', exists: true },
      { path: '/b', label: '~/b', exists: false },
    ],
    projects: [{ included: true }],
  }
  assert.deepEqual(rootOptions(view), [
    { value: 'all', label: 'All roots' },
    { value: '/a', label: '~/a' },
    { value: 'included', label: 'Included' },
  ])
  assert.deepEqual(rootOptions(null), [{ value: 'all', label: 'All roots' }])
})

test('markerLookup maps ids to the registry entries', () => {
  const lookup = markerLookup({
    markers: [
      { id: 'git', label: 'Git', color: 'orange' },
      { id: 'idea', label: 'IntelliJ', color: 'red' },
    ],
  })
  assert.equal(lookup.get('idea').label, 'IntelliJ')
  assert.equal(lookup.get('nope'), undefined)
})
