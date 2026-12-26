import test from 'node:test'
import assert from 'node:assert/strict'
import {
  editorConfigToPrefs,
  parseEditorConfig,
  resolveEditorConfig,
} from './editorconfig.js'

const CONFIG = `
root = true

[*]
indent_style = space
indent_size = 2
end_of_line = lf
insert_final_newline = true
trim_trailing_whitespace = true

[*.md]
trim_trailing_whitespace = false

[src/**.js]
indent_size = 4
max_line_length = off
`

test('parses root, sections and comments', () => {
  const config = parseEditorConfig(CONFIG)
  assert.equal(config.root, true)
  assert.equal(config.sections.length, 3)
  assert.equal(config.sections[1].props.trim_trailing_whitespace, 'false')
})

test('resolves sections by path and basename', () => {
  const config = parseEditorConfig(CONFIG)
  assert.equal(resolveEditorConfig(config, 'src/app.js').indent_size, '4')
  assert.equal(resolveEditorConfig(config, 'notes.md').trim_trailing_whitespace, 'false')
  assert.equal(resolveEditorConfig(config, 'README.md').indent_size, '2')
})

test('maps editorconfig keys to editor and prettier options', () => {
  assert.deepEqual(editorConfigToPrefs({
    indent_style: 'tab',
    indent_size: '4',
    end_of_line: 'crlf',
    insert_final_newline: 'false',
    trim_trailing_whitespace: 'true',
    max_line_length: '110',
  }), {
    useTabs: true,
    tabWidth: 4,
    endOfLine: 'crlf',
    insertFinalNewline: false,
    trimTrailingWhitespace: true,
    printWidth: 110,
  })
})
