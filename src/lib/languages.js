// Language identity for the status bar, formatting and minification. The
// editor's own grammar comes from @codemirror/language-data; this table is the
// app-level view that also knows which Prettier parser (if any) applies.

const BY_EXTENSION = {
  js: { id: 'javascript', label: 'JavaScript', parser: 'babel' },
  mjs: { id: 'javascript', label: 'JavaScript', parser: 'babel' },
  cjs: { id: 'javascript', label: 'JavaScript', parser: 'babel' },
  jsx: { id: 'jsx', label: 'JSX', parser: 'babel' },
  ts: { id: 'typescript', label: 'TypeScript', parser: 'typescript' },
  mts: { id: 'typescript', label: 'TypeScript', parser: 'typescript' },
  cts: { id: 'typescript', label: 'TypeScript', parser: 'typescript' },
  tsx: { id: 'tsx', label: 'TSX', parser: 'typescript' },
  json: { id: 'json', label: 'JSON', parser: 'json' },
  jsonc: { id: 'jsonc', label: 'JSON with comments', parser: 'json5' },
  json5: { id: 'json5', label: 'JSON5', parser: 'json5' },
  css: { id: 'css', label: 'CSS', parser: 'css' },
  scss: { id: 'scss', label: 'SCSS', parser: 'scss' },
  less: { id: 'less', label: 'Less', parser: 'less' },
  html: { id: 'html', label: 'HTML', parser: 'html' },
  htm: { id: 'html', label: 'HTML', parser: 'html' },
  vue: { id: 'vue', label: 'Vue', parser: 'vue' },
  md: { id: 'markdown', label: 'Markdown', parser: 'markdown' },
  markdown: { id: 'markdown', label: 'Markdown', parser: 'markdown' },
  mdx: { id: 'markdown', label: 'MDX', parser: 'mdx' },
  yaml: { id: 'yaml', label: 'YAML', parser: 'yaml' },
  yml: { id: 'yaml', label: 'YAML', parser: 'yaml' },
  xml: { id: 'xml', label: 'XML', parser: 'xml' },
  svg: { id: 'svg', label: 'SVG', parser: 'xml' },
  graphql: { id: 'graphql', label: 'GraphQL', parser: 'graphql' },
  gql: { id: 'graphql', label: 'GraphQL', parser: 'graphql' },
  py: { id: 'python', label: 'Python' },
  rb: { id: 'ruby', label: 'Ruby' },
  go: { id: 'go', label: 'Go' },
  rs: { id: 'rust', label: 'Rust' },
  java: { id: 'java', label: 'Java' },
  kt: { id: 'kotlin', label: 'Kotlin' },
  c: { id: 'c', label: 'C' },
  h: { id: 'c', label: 'C header' },
  cpp: { id: 'cpp', label: 'C++' },
  cc: { id: 'cpp', label: 'C++' },
  cxx: { id: 'cpp', label: 'C++' },
  hpp: { id: 'cpp', label: 'C++ header' },
  php: { id: 'php', label: 'PHP' },
  sql: { id: 'sql', label: 'SQL' },
  sh: { id: 'shell', label: 'Shell' },
  bash: { id: 'shell', label: 'Bash' },
  zsh: { id: 'shell', label: 'Zsh' },
  fish: { id: 'shell', label: 'Fish' },
  ps1: { id: 'powershell', label: 'PowerShell' },
  toml: { id: 'toml', label: 'TOML' },
  ini: { id: 'ini', label: 'INI' },
  conf: { id: 'ini', label: 'Config' },
  env: { id: 'dotenv', label: 'Dotenv' },
  txt: { id: 'text', label: 'Plain text' },
  log: { id: 'text', label: 'Log' },
  csv: { id: 'text', label: 'CSV' },
  diff: { id: 'diff', label: 'Diff' },
  patch: { id: 'diff', label: 'Patch' },
  svelte: { id: 'svelte', label: 'Svelte' },
  astro: { id: 'astro', label: 'Astro' },
  prisma: { id: 'prisma', label: 'Prisma' },
  lock: { id: 'text', label: 'Lockfile' },
}

const BY_NAME = {
  dockerfile: { id: 'dockerfile', label: 'Dockerfile' },
  makefile: { id: 'makefile', label: 'Makefile' },
  'cmakelists.txt': { id: 'cmake', label: 'CMake' },
  'package.json': { id: 'json', label: 'JSON', parser: 'json' },
  'package-lock.json': { id: 'json', label: 'JSON', parser: 'json' },
  'tsconfig.json': { id: 'jsonc', label: 'JSON with comments', parser: 'json5' },
  '.prettierrc': { id: 'json', label: 'JSON', parser: 'json' },
  '.editorconfig': { id: 'ini', label: 'INI' },
  '.gitignore': { id: 'text', label: 'Ignore list' },
  '.env': { id: 'dotenv', label: 'Dotenv' },
  '.env.local': { id: 'dotenv', label: 'Dotenv' },
}

const PLAIN = { id: 'text', label: 'Plain text' }

// A representative filename lets the editor pick a grammar for an untitled
// buffer after the user chooses a language explicitly.
const SAMPLES = {
  javascript: 'file.js',
  jsx: 'file.jsx',
  typescript: 'file.ts',
  tsx: 'file.tsx',
  json: 'file.json',
  jsonc: 'file.json',
  json5: 'file.json',
  css: 'file.css',
  scss: 'file.scss',
  less: 'file.less',
  html: 'file.html',
  vue: 'file.vue',
  markdown: 'file.md',
  yaml: 'file.yaml',
  xml: 'file.xml',
  svg: 'file.svg',
  graphql: 'file.graphql',
  python: 'file.py',
  ruby: 'file.rb',
  go: 'file.go',
  rust: 'file.rs',
  java: 'file.java',
  kotlin: 'file.kt',
  c: 'file.c',
  cpp: 'file.cpp',
  php: 'file.php',
  sql: 'file.sql',
  shell: 'file.sh',
  powershell: 'file.ps1',
  toml: 'file.toml',
  ini: 'file.ini',
  dotenv: '.env',
  dockerfile: 'Dockerfile',
  makefile: 'Makefile',
  cmake: 'CMakeLists.txt',
  diff: 'file.diff',
  svelte: 'file.svelte',
  astro: 'file.astro',
  prisma: 'file.prisma',
  text: null,
}

export function sampleNameForLanguage(id) {
  return SAMPLES[id] ?? null
}

function buildChoices() {
  const choices = new Map()
  for (const entry of [PLAIN, ...Object.values(BY_EXTENSION), ...Object.values(BY_NAME)]) {
    if (!choices.has(entry.id)) {
      choices.set(entry.id, { id: entry.id, label: entry.label, parser: entry.parser ?? null })
    }
  }
  return [...choices.values()].sort((a, b) => {
    if (a.id === 'text') return -1
    if (b.id === 'text') return 1
    return a.label.localeCompare(b.label)
  })
}

export const LANGUAGE_CHOICES = buildChoices()
export const FORMAT_LANGUAGE_CHOICES = LANGUAGE_CHOICES.filter((entry) => entry.parser)

export function detectLanguage(filename) {
  const name = String(filename ?? '').split('/').at(-1) ?? ''
  const lower = name.toLowerCase()
  const byName = BY_NAME[lower]
  if (byName) return { ...PLAIN, ...byName }
  if (lower.startsWith('.env.')) return { ...PLAIN, id: 'dotenv', label: 'Dotenv' }
  if (lower.startsWith('.prettierrc.')) return { ...PLAIN, id: 'jsonc', label: 'Prettier config', parser: 'json5' }
  if (lower.endsWith('.dockerfile')) return { ...PLAIN, id: 'dockerfile', label: 'Dockerfile' }
  const ext = lower.includes('.') ? lower.slice(lower.lastIndexOf('.') + 1) : ''
  return { ...PLAIN, ...(BY_EXTENSION[ext] ?? {}) }
}

export function prettierParserFor(language) {
  if (!language) return null
  if (typeof language === 'string') {
    const byId = Object.values(BY_EXTENSION).find((entry) => entry.id === language)
    return language.parser ?? byId?.parser ?? null
  }
  return language.parser ?? null
}

export const FORMATTABLE_LANGUAGES = new Set(
  Object.values(BY_EXTENSION)
    .filter((entry) => entry.parser)
    .map((entry) => entry.id),
)

export function languageLabel(language) {
  return language?.label ?? PLAIN.label
}
