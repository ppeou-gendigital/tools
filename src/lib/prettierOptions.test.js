import test from 'node:test'
import assert from 'node:assert/strict'
import {
  FORMAT_DEFAULTS,
  formatConfigFileName,
  parsePrettierConfig,
  prettierOptionsFrom,
  prettierParserOptions,
} from './prettierOptions.js'

test('merges defaults, settings, editorconfig and prettier config', () => {
  const options = prettierOptionsFrom({
    prefs: { prettier: { printWidth: 90, singleQuote: true, semi: false } },
    editorconfig: { indent_size: '4', indent_style: 'tab' },
    rc: { printWidth: 120, trailingComma: 'es5', unknownOption: true },
  })
  assert.equal(options.printWidth, 120)
  assert.equal(options.tabWidth, 4)
  assert.equal(options.useTabs, true)
  assert.equal(options.singleQuote, true)
  assert.equal(options.semi, false)
  assert.equal(options.trailingComma, 'es5')
  assert.equal(options.unknownOption, undefined)
  assert.equal(options.endOfLine, 'lf')
})

test('defaults remain stable', () => {
  const options = prettierOptionsFrom()
  assert.equal(options.printWidth, FORMAT_DEFAULTS.printWidth)
  assert.equal(options.tabWidth, 2)
  assert.equal(options.endOfLine, 'lf')
})

test('parses JSON5 and YAML configs', () => {
  assert.equal(parsePrettierConfig('.prettierrc', '{ semi: false }').semi, false)
  assert.equal(parsePrettierConfig('.prettierrc.yaml', 'printWidth: 80').printWidth, 80)
})

test('recognises config filenames', () => {
  assert.equal(formatConfigFileName('.prettierrc'), true)
  assert.equal(formatConfigFileName('.prettierrc.yml'), true)
  assert.equal(formatConfigFileName('prettier.config.js'), false)
})

test('strips editor-only options before calling Prettier', () => {
  const options = prettierParserOptions({ printWidth: 80, insertFinalNewline: true, trimTrailingWhitespace: false })
  assert.deepEqual(options, { printWidth: 80 })
})
