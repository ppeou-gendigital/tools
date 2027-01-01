import test from 'node:test'
import assert from 'node:assert/strict'
import {
  globToRegExp,
  matchAnyGlob,
  matchEditorConfigPattern,
  matchGlob,
  shouldIgnore,
} from './globs.js'

test('matches *, **, ? and braces', () => {
  assert.equal(matchGlob('src/app.js', '**/*.js'), true)
  assert.equal(matchGlob('app.js', '**/*.js'), true)
  assert.equal(matchGlob('app.ts', '*.{js,ts}'), true)
  assert.equal(matchGlob('app.ts', '*.js'), false)
  assert.equal(matchGlob('a/b/c.md', 'a/**/c.md'), true)
  assert.equal(matchGlob('a/b/c.md', 'a/?/c.md'), true)
  assert.equal(matchGlob('a/bb/c.md', 'a/?/c.md'), false)
})

test('glob regex is anchored', () => {
  const re = globToRegExp('*.js')
  assert.equal(re.test('app.js'), true)
  assert.equal(re.test('app.jsx'), false)
})

test('ignore rules apply to paths and names', () => {
  assert.equal(shouldIgnore('node_modules/react/index.js'), true)
  assert.equal(shouldIgnore('packages/x/node_modules/a.js'), true)
  assert.equal(shouldIgnore('.git/config'), true)
  assert.equal(shouldIgnore('src/app.js'), false)
  assert.equal(shouldIgnore('.env'), false)
  assert.equal(shouldIgnore('.env', undefined, { hidden: false }), true)
})

test('editorconfig patterns without a slash match the basename', () => {
  assert.equal(matchEditorConfigPattern('src/app.js', '*.js'), true)
  assert.equal(matchEditorConfigPattern('src/app.js', '*.ts'), false)
  assert.equal(matchEditorConfigPattern('src/lib/app.js', 'src/**/*.js'), true)
})

test('any-of helper works for exclude globs', () => {
  assert.equal(matchAnyGlob('src/app.test.js', ['*.test.js']), false)
  assert.equal(matchAnyGlob('src/app.test.js', ['**/*.test.js']), true)
})
