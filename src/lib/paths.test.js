import test from 'node:test'
import assert from 'node:assert/strict'
import {
  ancestors,
  basename,
  dirname,
  extname,
  isParentPath,
  joinPath,
  normalizePath,
  relativeTo,
  splitPath,
  uniqueName,
} from './paths.js'

test('normalises slashes and trims the workspace root', () => {
  assert.equal(normalizePath('src\\ui/./ide//'), 'src/ui/ide')
  assert.equal(normalizePath('/'), '')
  assert.equal(normalizePath('./'), '')
})

test('joins and splits paths', () => {
  assert.equal(joinPath('src', 'app.js'), 'src/app.js')
  assert.equal(joinPath('', 'app.js'), 'app.js')
  assert.equal(joinPath('src/docs', '../app.js'), 'src/app.js')
  assert.deepEqual(splitPath('src/ui/ide.jsx'), ['src', 'ui', 'ide.jsx'])
  assert.equal(basename('src/ui/ide.jsx'), 'ide.jsx')
  assert.equal(dirname('src/ui/ide.jsx'), 'src/ui')
  assert.equal(dirname('README.md'), '')
})

test('reads extensions without treating dotfiles as extensions', () => {
  assert.equal(extname('src/app.test.js'), 'js')
  assert.equal(extname('README.MD'), 'md')
  assert.equal(extname('.env'), '')
  assert.equal(extname('Makefile'), '')
})

test('walks ancestors nearest first ending at the root', () => {
  assert.deepEqual(ancestors('src/ui/ide.jsx'), ['src/ui', 'src', ''])
  assert.deepEqual(ancestors('README.md'), [''])
})

test('computes relative paths and parent checks', () => {
  assert.equal(relativeTo('src', 'src/ui/ide.jsx'), 'ui/ide.jsx')
  assert.equal(relativeTo('', 'src/app.js'), 'src/app.js')
  assert.equal(isParentPath('src', 'src/ui'), true)
  assert.equal(isParentPath('src', 'src2/ui'), false)
})

test('unique names use a space and counter before the extension', () => {
  assert.equal(uniqueName(['README.md'], 'README.md'), 'README 2.md')
  assert.equal(uniqueName(['README.md', 'README 2.md'], 'README.md'), 'README 3.md')
  assert.equal(uniqueName([], 'notes'), 'notes')
})
