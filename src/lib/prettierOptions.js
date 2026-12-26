// Resolution of formatting options: built-in defaults, then the user's
// settings, then .editorconfig, then the nearest .prettierrc. The buffer is
// always formatted with LF endings; the document's own EOL is reapplied on save.

import JSON5 from 'json5'
import YAML from 'yaml'
import { editorConfigToPrefs } from './editorconfig.js'
import { detectLanguage } from './languages.js'

export const FORMAT_DEFAULTS = {
  printWidth: 100,
  tabWidth: 2,
  useTabs: false,
  semi: true,
  singleQuote: false,
  jsxSingleQuote: false,
  trailingComma: 'all',
  bracketSpacing: true,
  bracketSameLine: false,
  arrowParens: 'always',
  proseWrap: 'preserve',
  htmlWhitespaceSensitivity: 'css',
  vueIndentScriptAndStyle: false,
  quoteProps: 'as-needed',
  singleAttributePerLine: false,
  insertFinalNewline: true,
  trimTrailingWhitespace: false,
}

const ACCEPTED = new Set([
  'printWidth',
  'tabWidth',
  'useTabs',
  'semi',
  'singleQuote',
  'jsxSingleQuote',
  'trailingComma',
  'bracketSpacing',
  'bracketSameLine',
  'arrowParens',
  'proseWrap',
  'htmlWhitespaceSensitivity',
  'vueIndentScriptAndStyle',
  'quoteProps',
  'singleAttributePerLine',
  'insertFinalNewline',
  'trimTrailingWhitespace',
  'xmlWhitespaceSensitivity',
  'xmlSelfClosingSpace',
  'xmlSortAttributesByKey',
  'xmlQuoteAttributes',
])

function pick(source) {
  const out = {}
  if (!source || typeof source !== 'object') return out
  for (const [key, value] of Object.entries(source)) {
    if (ACCEPTED.has(key) && value !== undefined && value !== null && value !== '') out[key] = value
  }
  return out
}

export function parsePrettierConfig(name, text) {
  const lower = String(name).toLowerCase()
  if (lower.endsWith('.yaml') || lower.endsWith('.yml')) return YAML.parse(text) ?? {}
  return JSON5.parse(text) ?? {}
}

export function formatConfigFileName(name) {
  const lower = String(name).toLowerCase()
  return (
    lower === '.prettierrc' ||
    lower === '.prettierrc.json' ||
    lower === '.prettierrc.json5' ||
    lower === '.prettierrc.yaml' ||
    lower === '.prettierrc.yml' ||
    /^\.prettierrc\.(json|json5|ya?ml)$/.test(lower)
  )
}

export function prettierOptionsFrom({ prefs = {}, rc = null, editorconfig = null } = {}) {
  const fromEditorConfig = editorConfigToPrefs(editorconfig ?? {})
  const merged = {
    ...FORMAT_DEFAULTS,
    // The editor's indentation is a sensible formatter default; explicit
    // settings, .editorconfig and .prettierrc all override it below.
    tabWidth: Number(prefs.tabSize) > 0 ? Number(prefs.tabSize) : FORMAT_DEFAULTS.tabWidth,
    useTabs: prefs.insertSpaces === false,
    ...pick(prefs.prettier ?? {}),
    ...pick(fromEditorConfig),
    ...pick(rc ?? {}),
  }
  // The editor owns line endings, and a formatting pass must never flip the
  // file between LF and CRLF just because Prettier was called.
  merged.endOfLine = 'lf'
  if (typeof merged.printWidth !== 'number' || merged.printWidth <= 0) merged.printWidth = 100
  if (typeof merged.tabWidth !== 'number' || merged.tabWidth <= 0) merged.tabWidth = 2
  return merged
}

export function parserForFile(name) {
  return detectLanguage(name).parser ?? null
}

export function prettierParserOptions(options) {
  const { insertFinalNewline, trimTrailingWhitespace, ...rest } = options
  return rest
}
