// Notepad++-style text transforms. Every function takes and returns a string;
// the editor decides whether the selection or the whole document is the input.

function lines(text) {
  return String(text).split('\n')
}

export function sortLines(text, { descending = false, caseSensitive = true, numeric = false } = {}) {
  const compare = (a, b) => {
    if (numeric) {
      const na = Number.parseFloat(a)
      const nb = Number.parseFloat(b)
      if (Number.isFinite(na) && Number.isFinite(nb) && na !== nb) return na - nb
    }
    if (!caseSensitive) return a.localeCompare(b, undefined, { sensitivity: 'base' })
    return a < b ? -1 : a > b ? 1 : 0
  }
  return lines(text).sort((a, b) => (descending ? compare(b, a) : compare(a, b))).join('\n')
}

export function uniqueLines(text, { caseSensitive = true } = {}) {
  const seen = new Set()
  const out = []
  for (const line of lines(text)) {
    const key = caseSensitive ? line : line.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(line)
  }
  return out.join('\n')
}

export function trimTrailing(text) {
  return lines(text)
    .map((line) => line.replace(/[ \t]+$/g, ''))
    .join('\n')
}

export function removeBlankLines(text) {
  return lines(text)
    .filter((line) => line.trim() !== '')
    .join('\n')
}

export function reverseLines(text) {
  return lines(text).reverse().join('\n')
}

export function joinLines(text, separator = ' ') {
  return lines(text)
    .map((line) => line.trim())
    .filter(Boolean)
    .join(separator)
}

export function addLineNumbers(text, { start = 1, separator = ': ' } = {}) {
  const width = String(start + lines(text).length - 1).length
  return lines(text)
    .map((line, index) => `${String(start + index).padStart(width, ' ')}${separator}${line}`)
    .join('\n')
}

export function removeLineNumbers(text) {
  return lines(text)
    .map((line) => line.replace(/^\s*\d+[:.)\t ]\s?/, ''))
    .join('\n')
}

export function tabsToSpaces(text, size = 2) {
  return String(text).replace(/\t/g, ' '.repeat(Math.max(1, size)))
}

export function spacesToTabs(text, size = 2) {
  const width = Math.max(1, size)
  return String(text).replace(new RegExp(` {${width}}`, 'g'), '\t')
}

function words(text) {
  return String(text)
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
}

export function changeCase(text, mode) {
  if (mode === 'upper') return String(text).toUpperCase()
  if (mode === 'lower') return String(text).toLowerCase()
  if (mode === 'title') {
    return String(text).replace(/\b[\p{L}\p{N}]/gu, (char) => char.toUpperCase())
  }
  if (mode === 'snake') return words(text).map((w) => w.toLowerCase()).join('_')
  if (mode === 'kebab') return words(text).map((w) => w.toLowerCase()).join('-')
  if (mode === 'camel') {
    return words(text)
      .map((word, index) => {
        const lower = word.toLowerCase()
        return index === 0 ? lower : lower[0].toUpperCase() + lower.slice(1)
      })
      .join('')
  }
  if (mode === 'pascal') {
    return words(text)
      .map((word) => {
        const lower = word.toLowerCase()
        return lower[0].toUpperCase() + lower.slice(1)
      })
      .join('')
  }
  if (mode === 'constant') return words(text).map((w) => w.toUpperCase()).join('_')
  return text
}

function reviverSort(_key, value) {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, value[key]]))
  }
  return value
}

export function jsonPretty(text, indent = 2) {
  return `${JSON.stringify(JSON.parse(text), null, indent)}\n`
}

export function jsonSortKeys(text, indent = 2) {
  return `${JSON.stringify(JSON.parse(text), reviverSort, indent)}\n`
}

export function jsonMinify(text) {
  return JSON.stringify(JSON.parse(text))
}

export function jsonEscape(text) {
  return JSON.stringify(String(text)).slice(1, -1)
}

export function jsonUnescape(text) {
  return JSON.parse(`"${String(text).replace(/"/g, '\\"')}"`)
}

export function base64Encode(text) {
  const bytes = new TextEncoder().encode(String(text))
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary)
}

export function base64Decode(text) {
  const binary = atob(String(text).replace(/\s+/g, ''))
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0))
  return new TextDecoder().decode(bytes)
}

export function urlEncode(text) {
  return encodeURIComponent(String(text))
}

export function urlDecode(text) {
  return decodeURIComponent(String(text))
}

export function duplicateLines(text) {
  return lines(text)
    .flatMap((line) => [line, line])
    .join('\n')
}

export function deleteLinesMatching(text, pattern) {
  const re = new RegExp(pattern)
  return lines(text)
    .filter((line) => !re.test(line))
    .join('\n')
}

export function stats(text) {
  const value = String(text)
  const lineCount = value === '' ? 0 : value.split('\n').length
  const wordCount = value.trim() ? value.trim().split(/\s+/).length : 0
  return {
    lines: lineCount,
    words: wordCount,
    chars: value.length,
    bytes: new TextEncoder().encode(value).length,
  }
}

export const TRANSFORMS = {
  'sort-asc': (text) => sortLines(text),
  'sort-desc': (text) => sortLines(text, { descending: true }),
  'sort-asc-numeric': (text) => sortLines(text, { numeric: true }),
  'sort-desc-numeric': (text) => sortLines(text, { descending: true, numeric: true }),
  'sort-asc-ci': (text) => sortLines(text, { caseSensitive: false }),
  unique: (text) => uniqueLines(text),
  'trim-trailing': (text) => trimTrailing(text),
  'remove-blank': (text) => removeBlankLines(text),
  reverse: (text) => reverseLines(text),
  join: (text) => joinLines(text),
  'add-lines': (text) => addLineNumbers(text),
  'remove-lines': (text) => removeLineNumbers(text),
  'tabs-to-spaces': (text, size) => tabsToSpaces(text, size),
  'spaces-to-tabs': (text, size) => spacesToTabs(text, size),
  'case-upper': (text) => changeCase(text, 'upper'),
  'case-lower': (text) => changeCase(text, 'lower'),
  'case-title': (text) => changeCase(text, 'title'),
  'case-snake': (text) => changeCase(text, 'snake'),
  'case-kebab': (text) => changeCase(text, 'kebab'),
  'case-camel': (text) => changeCase(text, 'camel'),
  'case-pascal': (text) => changeCase(text, 'pascal'),
  'json-pretty': (text) => jsonPretty(text),
  'json-sort': (text) => jsonSortKeys(text),
  'json-minify': (text) => jsonMinify(text),
  'json-escape': (text) => jsonEscape(text),
  'json-unescape': (text) => jsonUnescape(text),
  duplicate: (text) => duplicateLines(text),
  'base64-encode': (text) => base64Encode(text),
  'base64-decode': (text) => base64Decode(text),
  'url-encode': (text) => urlEncode(text),
  'url-decode': (text) => urlDecode(text),
}
