import test from 'node:test'
import assert from 'node:assert/strict'
import { docPathLabel, docPathTooltip } from './docPath.js'

const workspaces = [
  { id: 'ws-1', name: 'demo-project' },
  { id: 'ws-2', name: 'other' },
]

test('a workspace file at the folder root includes the folder name', () => {
  const doc = {
    name: 'pricing-block-parser.js',
    path: 'pricing-block-parser.js',
    source: { kind: 'disk', workspaceId: 'ws-1' },
  }
  assert.equal(docPathLabel(doc, workspaces), 'demo-project/pricing-block-parser.js')
  assert.equal(docPathTooltip(doc, workspaces), 'demo-project/pricing-block-parser.js')
})

test('nested workspace paths keep the folder and the relative path', () => {
  const doc = {
    name: 'app.js',
    path: 'src/app.js',
    source: { kind: 'disk', workspaceId: 'ws-1' },
  }
  assert.equal(docPathLabel(doc, workspaces), 'demo-project/src/app.js')
})

test('paths that already start with the folder name are not doubled', () => {
  const doc = {
    name: 'app.js',
    path: 'demo-project/src/app.js',
    source: { kind: 'disk', workspaceId: 'ws-1' },
  }
  assert.equal(docPathLabel(doc, workspaces), 'demo-project/src/app.js')
})

test('files opened outside a folder explain why there is no path', () => {
  const doc = {
    name: 'pricing-block-parser.js',
    path: '',
    source: { kind: 'disk', workspaceId: null },
  }
  assert.equal(docPathLabel(doc, workspaces), 'pricing-block-parser.js')
  assert.match(docPathTooltip(doc, workspaces), /does not expose the disk path/)
})

test('URL documents show the full URL', () => {
  const doc = {
    name: 'README.md',
    path: 'https://raw.githubusercontent.com/mdn/content/main/README.md',
    source: { kind: 'url', url: 'https://raw.githubusercontent.com/mdn/content/main/README.md' },
  }
  assert.equal(
    docPathLabel(doc, workspaces),
    'https://raw.githubusercontent.com/mdn/content/main/README.md',
  )
  assert.equal(
    docPathTooltip(doc, workspaces),
    'https://raw.githubusercontent.com/mdn/content/main/README.md',
  )
})

test('untitled documents and dirty markers', () => {
  const doc = { name: 'Untitled-1', path: '', source: { kind: 'untitled' } }
  assert.equal(docPathLabel(doc, workspaces), 'Untitled-1')
  assert.match(docPathTooltip(doc, workspaces, { dirty: true }), /Not saved to disk/)
  assert.match(docPathTooltip(doc, workspaces, { dirty: true }), /Unsaved changes/)
})
