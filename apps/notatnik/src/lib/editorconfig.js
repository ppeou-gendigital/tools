// EditorConfig parsing + resolution. We support the properties that map onto
// editor and formatting behaviour; unknown keys are kept but ignored.

import { matchEditorConfigPattern } from './globs.js'

export function parseEditorConfig(text) {
  const sections = []
  let current = { pattern: '*', props: {} }
  let root = false
  for (const rawLine of String(text).split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#') || line.startsWith(';')) continue
    if (line.startsWith('[') && line.endsWith(']')) {
      if (Object.keys(current.props).length || current.pattern !== '*') sections.push(current)
      current = { pattern: line.slice(1, -1).trim(), props: {} }
      continue
    }
    const eq = line.indexOf('=')
    if (eq === -1) continue
    const key = line.slice(0, eq).trim().toLowerCase()
    const value = line.slice(eq + 1).trim()
    if (key === 'root') root = value.toLowerCase() === 'true'
    else current.props[key] = value
  }
  if (Object.keys(current.props).length || current.pattern !== '*') sections.push(current)
  return { root, sections }
}

export function resolveEditorConfig(config, relativePath) {
  if (!config) return {}
  const props = {}
  for (const section of config.sections ?? []) {
    if (section.pattern === '*') {
      Object.assign(props, section.props)
      continue
    }
    if (matchEditorConfigPattern(relativePath, section.pattern)) Object.assign(props, section.props)
  }
  return props
}

export function editorConfigToPrefs(props = {}) {
  const out = {}
  if (props.indent_style === 'tab') out.useTabs = true
  if (props.indent_style === 'space') out.useTabs = false
  const size = Number(props.indent_size ?? props.tab_width)
  if (Number.isFinite(size) && size > 0) out.tabWidth = Math.min(12, size)
  if (props.end_of_line === 'crlf') out.endOfLine = 'crlf'
  if (props.end_of_line === 'lf') out.endOfLine = 'lf'
  if (props.end_of_line === 'cr') out.endOfLine = 'cr'
  if (props.insert_final_newline === 'true') out.insertFinalNewline = true
  if (props.insert_final_newline === 'false') out.insertFinalNewline = false
  if (props.trim_trailing_whitespace === 'true') out.trimTrailingWhitespace = true
  if (props.trim_trailing_whitespace === 'false') out.trimTrailingWhitespace = false
  if (props.max_line_length && props.max_line_length !== 'off') {
    const width = Number(props.max_line_length)
    if (Number.isFinite(width) && width > 0) out.printWidth = Math.min(400, width)
  }
  return out
}
