import test from 'node:test'
import assert from 'node:assert/strict'
import {
  FORMAT_LANGUAGE_CHOICES,
  LANGUAGE_CHOICES,
  detectLanguage,
  prettierParserFor,
  sampleNameForLanguage,
} from './languages.js'

test('detects common languages by extension', () => {
  assert.equal(detectLanguage('src/app.js').id, 'javascript')
  assert.equal(detectLanguage('app.tsx').label, 'TSX')
  assert.equal(detectLanguage('style.scss').parser, 'scss')
  assert.equal(detectLanguage('data.json').parser, 'json')
  assert.equal(detectLanguage('README.md').parser, 'markdown')
  assert.equal(detectLanguage('icon.svg').parser, 'xml')
  assert.equal(detectLanguage('.prettierrc').parser, 'json')
})

test('detects special filenames', () => {
  assert.equal(detectLanguage('Dockerfile').label, 'Dockerfile')
  assert.equal(detectLanguage('.env').label, 'Dotenv')
  assert.equal(detectLanguage('.env.local').label, 'Dotenv')
  assert.equal(detectLanguage('Makefile').label, 'Makefile')
  assert.equal(detectLanguage('tsconfig.json').parser, 'json5')
})

test('falls back to plain text', () => {
  assert.equal(detectLanguage('notes.unknown').label, 'Plain text')
  assert.equal(detectLanguage('LICENSE').label, 'Plain text')
})

test('reports Prettier parsers only where supported', () => {
  assert.equal(prettierParserFor(detectLanguage('app.mjs')), 'babel')
  assert.equal(prettierParserFor(detectLanguage('app.ts')), 'typescript')
  assert.equal(prettierParserFor(detectLanguage('style.less')), 'less')
  assert.equal(prettierParserFor(detectLanguage('main.py')), null)
  assert.equal(prettierParserFor('css'), 'css')
})

test('language choices are unique and include plain text', () => {
  const ids = LANGUAGE_CHOICES.map((entry) => entry.id)
  assert.equal(new Set(ids).size, ids.length)
  assert.ok(ids.includes('text'))
  assert.ok(ids.includes('javascript'))
  assert.equal(LANGUAGE_CHOICES[0].id, 'text')
  assert.ok(FORMAT_LANGUAGE_CHOICES.length > 10)
  assert.ok(FORMAT_LANGUAGE_CHOICES.every((entry) => entry.parser))
  assert.ok(FORMAT_LANGUAGE_CHOICES.some((entry) => entry.id === 'javascript'))
  assert.equal(FORMAT_LANGUAGE_CHOICES.some((entry) => entry.id === 'python'), false)
})

test('explicit languages have representative filenames for grammar lookup', () => {
  assert.equal(sampleNameForLanguage('javascript'), 'file.js')
  assert.equal(sampleNameForLanguage('markdown'), 'file.md')
  assert.equal(sampleNameForLanguage('dockerfile'), 'Dockerfile')
  assert.equal(sampleNameForLanguage('text'), null)
})
