// CodeMirror grammars are large and mutually independent, so each one loads on
// demand. The cache keeps a pending promise per language, not per file.

import { LanguageDescription } from '@codemirror/language'
import { languages } from '@codemirror/language-data'
import { sampleNameForLanguage } from '../../../lib/languages.js'

const cache = new Map()

const FALLBACK_NAME = {
  jsonc: 'JSON',
  json5: 'JSON',
  svg: 'XML',
  xsd: 'XML',
  xsl: 'XML',
  toml: 'TOML',
  sh: 'Shell',
  bash: 'Shell',
  zsh: 'Shell',
  ksh: 'Shell',
  jsx: 'JSX',
  tsx: 'TSX',
}

function descriptionFor(filename) {
  const match = LanguageDescription.matchFilename(languages, filename)
  if (match) return match
  const ext = String(filename).split('.').at(-1)?.toLowerCase()
  const name = FALLBACK_NAME[ext]
  return name ? languages.find((entry) => entry.name === name) ?? null : null
}

export function loadLanguage(filename, languageId) {
  // An explicit language choice wins over the filename, so an untitled buffer
  // can be highlighted as JavaScript once the user picks it.
  const sample = languageId ? sampleNameForLanguage(languageId) : null
  const description = (sample ? descriptionFor(sample) : null) ?? descriptionFor(filename)
  if (!description) return Promise.resolve(null)
  const key = description.name
  const cached = cache.get(key)
  if (cached) return cached
  const promise = description
    .load()
    .then((support) => support)
    .catch((error) => {
      console.warn(`notatnik: could not load the ${key} grammar`, error)
      return null
    })
  cache.set(key, promise)
  return promise
}
