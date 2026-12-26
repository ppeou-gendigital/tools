// Formatting and minification run here so a large file never blocks typing.
// Prettier, Terser, csso and SVGO are imported on first use and live in their
// own chunks; the initial editor bundle does not pay for them.

import { minifyHtml } from '../lib/htmlmin.js'
import { minifyXml } from '../lib/xmlmin.js'
import JSON5 from 'json5'

function familyFor(parser) {
  if (['babel', 'json', 'json5', 'json-stringify', 'babel-flow'].includes(parser)) return 'babel'
  if (['typescript', 'flow'].includes(parser)) return 'typescript'
  if (['css', 'scss', 'less'].includes(parser)) return 'css'
  if (['html', 'vue', 'angular'].includes(parser)) return 'html'
  if (['markdown', 'mdx'].includes(parser)) return 'markdown'
  if (parser === 'yaml') return 'yaml'
  if (parser === 'graphql') return 'graphql'
  if (parser === 'xml' || parser === 'svg') return 'xml'
  throw new Error(`No formatter is wired up for "${parser}"`)
}

const pluginCache = new Map()

async function pluginsFor(parser) {
  const family = familyFor(parser)
  if (pluginCache.has(family)) return pluginCache.get(family)
  let plugins
  if (family === 'babel') {
    const [babel, estree] = await Promise.all([
      import('prettier/plugins/babel'),
      import('prettier/plugins/estree'),
    ])
    plugins = [babel, estree]
  } else if (family === 'typescript') {
    const [typescript, estree] = await Promise.all([
      import('prettier/plugins/typescript'),
      import('prettier/plugins/estree'),
    ])
    plugins = [typescript, estree]
  } else if (family === 'css') {
    plugins = [await import('prettier/plugins/postcss')]
  } else if (family === 'html') {
    plugins = [await import('prettier/plugins/html')]
  } else if (family === 'markdown') {
    plugins = [await import('prettier/plugins/markdown')]
  } else if (family === 'yaml') {
    plugins = [await import('prettier/plugins/yaml')]
  } else if (family === 'graphql') {
    plugins = [await import('prettier/plugins/graphql')]
  } else if (family === 'xml') {
    const xml = await import('@prettier/plugin-xml')
    plugins = [xml.default ?? xml]
  } else {
    throw new Error(`No formatter is wired up for "${parser}"`)
  }
  pluginCache.set(family, plugins)
  return plugins
}

function tidy(text, options) {
  let value = String(text).replace(/\r\n?/g, '\n')
  if (options.trimTrailingWhitespace) {
    value = value.replace(/[ \t]+(?=\n)/g, '')
  }
  if (options.insertFinalNewline === false) value = value.replace(/\n+$/g, '')
  else if (!value.endsWith('\n')) value += '\n'
  return value
}

async function runFormat({ text, parser, options = {} }) {
  const prettier = await import('prettier/standalone')
  const plugins = await pluginsFor(parser)
  const cleaned = { ...options }
  delete cleaned.insertFinalNewline
  delete cleaned.trimTrailingWhitespace
  const output = await prettier.format(text, {
    parser,
    plugins,
    ...cleaned,
    endOfLine: 'lf',
  })
  return { text: tidy(output, options) }
}

async function runMinify(kind, text, options = {}) {
  if (kind === 'js') {
    const { minify } = await import('terser')
    const result = await minify(text, {
      compress: true,
      mangle: true,
      format: { comments: false },
      ...options.terser,
    })
    if (typeof result.code !== 'string') throw new Error('Terser returned no output')
    return { text: result.code }
  }
  if (kind === 'css') {
    const csso = await import('csso')
    return { text: csso.minify(text, { restructure: true }).css }
  }
  if (kind === 'json') {
    return { text: JSON.stringify(JSON5.parse(text)) }
  }
  if (kind === 'html') {
    return { text: minifyHtml(text) }
  }
  if (kind === 'xml') {
    return { text: minifyXml(text) }
  }
  if (kind === 'svg') {
    const { optimize } = await import('svgo/browser')
    const result = optimize(text, { multipass: true })
    return { text: result.data }
  }
  throw new Error(`Unknown minifier "${kind}"`)
}

self.onmessage = async (event) => {
  const { id, kind, text, parser, options } = event.data ?? {}
  const started = performance.now()
  try {
    let result
    if (kind === 'format') result = await runFormat({ text, parser, options })
    else result = await runMinify(kind, text, options)
    const bytesBefore = new TextEncoder().encode(text).length
    const bytesAfter = new TextEncoder().encode(result.text).length
    self.postMessage({
      id,
      ok: true,
      text: result.text,
      bytesBefore,
      bytesAfter,
      duration: performance.now() - started,
    })
  } catch (error) {
    self.postMessage({
      id,
      ok: false,
      error: error?.message ?? String(error),
      loc: error?.loc ?? null,
      duration: performance.now() - started,
    })
  }
}
