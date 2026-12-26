// Finds the nearest .prettierrc and the applicable .editorconfig sections for
// a workspace file. JS/TS Prettier configs are intentionally not executed:
// extension pages forbid eval, so only data configs are honoured.

import { ancestors, dirname, joinPath, relativeTo } from '../lib/paths.js'
import { parseEditorConfig, resolveEditorConfig } from '../lib/editorconfig.js'
import { formatConfigFileName, parsePrettierConfig } from '../lib/prettierOptions.js'
import { readTextAtPath } from './fsa.js'

const RC_NAMES = [
  '.prettierrc',
  '.prettierrc.json',
  '.prettierrc.json5',
  '.prettierrc.yaml',
  '.prettierrc.yml',
]

async function readOptional(root, path) {
  try {
    return await readTextAtPath(root, path)
  } catch {
    return null
  }
}

export async function loadFormatConfig(root, filePath) {
  const dirs = ancestors(filePath)
  let editorconfig = {}
  let rc = null
  let rcName = null
  let note = null

  // EditorConfig: walk from the file outwards until a file with root=true.
  const configs = []
  for (const dir of dirs) {
    const text = await readOptional(root, joinPath(dir, '.editorconfig'))
    if (text == null) continue
    const parsed = parseEditorConfig(text)
    configs.push({ dir, parsed })
    if (parsed.root) break
  }
  for (const entry of configs) {
    const relative = relativeTo(entry.dir, filePath)
    editorconfig = { ...resolveEditorConfig(entry.parsed, relative), ...editorconfig }
  }

  // Prettier config: nearest data config wins.
  for (const dir of dirs) {
    for (const name of RC_NAMES) {
      const text = await readOptional(root, joinPath(dir, name))
      if (text == null) continue
      try {
        rc = parsePrettierConfig(name, text)
        rcName = joinPath(dir, name)
      } catch (error) {
        note = `${joinPath(dir, name)}: ${error.message}`
      }
      break
    }
    if (rc || note) break
  }

  if (!rc && !note) {
    for (const dir of dirs) {
      const manifest = await readOptional(root, joinPath(dir, 'package.json'))
      if (manifest == null) continue
      try {
        const parsed = JSON.parse(manifest)
        if (parsed?.prettier && typeof parsed.prettier === 'object') {
          rc = parsed.prettier
          rcName = joinPath(dir, 'package.json')
          break
        }
      } catch {
        // A malformed package.json is not a formatting error.
      }
    }
  }

  if (!rc && !note) {
    for (const dir of dirs) {
      for (const name of ['prettier.config.js', 'prettier.config.mjs', '.prettierrc.js', 'prettier.config.cjs']) {
        const text = await readOptional(root, joinPath(dir, name))
        if (text != null) {
          note = `${joinPath(dir, name)} is a JavaScript config; notatnik cannot execute it under the extension security policy`
          break
        }
      }
      if (note) break
    }
  }

  return {
    editorconfig,
    rc,
    rcName,
    note,
    configDir: rcName ? dirname(rcName) : '',
  }
}

export function isPrettierConfigName(name) {
  return formatConfigFileName(name)
}
