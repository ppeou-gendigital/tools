import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  buildRegistry,
  createProjects,
  displayPath,
  expandHome,
  globMatch,
  isInside,
  matchMarkers,
  mergeById,
  projectId,
  rankOpeners,
  scanRoot,
  shouldIgnore,
} from './projects.mjs'
import { DEFAULT_MARKERS, DEFAULT_OPENERS } from './projectRegistry.mjs'

// ---------- fixtures ----------

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'local-ops-projects-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}

function makeTree(base, dirs, files = []) {
  for (const dir of dirs) mkdirSync(join(base, dir), { recursive: true })
  for (const file of files) {
    mkdirSync(join(base, file, '..'), { recursive: true })
    writeFileSync(join(base, file), '')
  }
}

const entry = (name, type) => ({
  name,
  isDirectory: () => type === 'dir',
  isFile: () => type === 'file',
  isSymbolicLink: () => false,
})

function fakeExec({ branch = 'main\n', status = '' } = {}) {
  const calls = []
  const run = async (bin, args) => {
    calls.push([bin, ...args])
    if (args.includes('--abbrev-ref')) return { code: 0, out: branch, err: '' }
    if (args.includes('--porcelain')) return { code: 0, out: status, err: '' }
    return { code: 0, out: '', err: '' }
  }
  run.calls = calls
  return run
}

// ---------- pure helpers ----------

test('expandHome and displayPath round-trip', () => {
  assert.equal(expandHome('~/codes', '/Users/me'), '/Users/me/codes')
  assert.equal(expandHome('~', '/Users/me'), '/Users/me')
  assert.equal(expandHome('/absolute', '/Users/me'), '/absolute')
  assert.equal(expandHome('', '/Users/me'), '')
  assert.equal(displayPath('/Users/me/codes/x', '/Users/me'), '~/codes/x')
  assert.equal(displayPath('/Users/me', '/Users/me'), '~')
  assert.equal(displayPath('/tmp/x', '/Users/me'), '/tmp/x')
})

test('isInside rejects the prefix trap and parent escapes', () => {
  assert.equal(isInside('/a/b', '/a'), true)
  assert.equal(isInside('/a/ab', '/a'), true)
  assert.equal(isInside('/ab/c', '/a'), false)
  assert.equal(isInside('/a', '/a'), true)
  assert.equal(isInside('/a/../etc', '/a'), false)
  assert.equal(isInside('/etc/passwd', '/a'), false)
})

test('globMatch handles the marker patterns', () => {
  assert.equal(globMatch('*.xcodeproj', 'App.xcodeproj'), true)
  assert.equal(globMatch('*.xcodeproj', 'App.xcworkspace'), false)
  assert.equal(globMatch('README*', 'README.md'), true)
  assert.equal(globMatch('Dockerfile*', 'Dockerfile.dev'), true)
  assert.equal(globMatch('a.b', 'axb'), false)
})

test('markers respect kind, strength, and names lists', () => {
  const entries = [entry('.git', 'dir'), entry('pom.xml', 'file'), entry('README.md', 'file')]
  assert.deepEqual(matchMarkers(entries, DEFAULT_MARKERS), ['git', 'maven'])
  assert.deepEqual(matchMarkers(entries, DEFAULT_MARKERS, { strength: 'weak' }), ['readme'])

  const worktree = [entry('.git', 'file')]
  assert.deepEqual(matchMarkers(worktree, DEFAULT_MARKERS), ['git'])

  const gradle = [entry('build.gradle.kts', 'file')]
  assert.deepEqual(matchMarkers(gradle, DEFAULT_MARKERS), ['gradle'])
})

test('ignored directories are dependencies, build output, and dot folders', () => {
  assert.equal(shouldIgnore('node_modules'), true)
  assert.equal(shouldIgnore('dist'), true)
  assert.equal(shouldIgnore('.next'), true)
  assert.equal(shouldIgnore('src'), false)
  assert.equal(shouldIgnore('TARGET'), true)
})

test('rankOpeners puts the fitting editor first, then the rest by rank', () => {
  const ranked = rankOpeners(['git', 'idea', 'maven'], DEFAULT_MARKERS, DEFAULT_OPENERS)
  assert.equal(ranked[0], 'intellij')
  assert.ok(ranked.indexOf('vscode') < ranked.indexOf('terminal'))
  assert.equal(new Set(ranked).size, DEFAULT_OPENERS.length)
  assert.equal(new Set(ranked).size, ranked.length)

  const node = rankOpeners(['git', 'node'], DEFAULT_MARKERS, DEFAULT_OPENERS)
  assert.equal(node[0], 'vscode')
  assert.equal(rankOpeners([], DEFAULT_MARKERS, DEFAULT_OPENERS)[0], 'vscode')
})

test('mergeById overrides, appends, and disables by id', () => {
  const merged = mergeById(DEFAULT_OPENERS, [
    { id: 'vscode', label: 'VS Code Insiders', rank: 1 },
    { id: 'custom', label: 'Custom', detect: { kind: 'always' }, args: ['{path}'] },
    { id: 'finder', disabled: true },
  ])
  assert.equal(merged.find((opener) => opener.id === 'vscode').label, 'VS Code Insiders')
  assert.ok(merged.some((opener) => opener.id === 'custom'))
  assert.ok(!merged.some((opener) => opener.id === 'finder'))
})

test('buildRegistry normalizes roots, depth, and ignores', () => {
  const registry = buildRegistry(
    {
      roots: ['~/codes', { path: '/tmp/work', label: 'Work' }],
      includes: ['~/codes/solo'],
      depth: 9,
      ignores: ['tmp-cache'],
      markers: [{ id: 'idea', disabled: true }, { id: 'nx', kind: 'file', name: 'nx.json' }],
    },
    { home: '/Users/me' },
  )
  assert.deepEqual(
    registry.roots.map((root) => [root.path, root.label]),
    [
      ['/Users/me/codes', '~/codes'],
      ['/tmp/work', 'Work'],
    ],
  )
  assert.equal(registry.depth, 5)
  assert.ok(registry.ignores.includes('tmp-cache'))
  assert.ok(!registry.markers.some((marker) => marker.id === 'idea'))
  assert.equal(registry.markers.find((marker) => marker.id === 'nx').strength, 'strong')
  assert.equal(registry.includes[0].path, '/Users/me/codes/solo')
  assert.equal(registry.source, 'config')
})

test('project ids are stable and opaque', () => {
  assert.equal(projectId('/a/b'), projectId('/a/b'))
  assert.notEqual(projectId('/a/b'), projectId('/a/c'))
  assert.match(projectId('/a/b'), /^prj_[\w-]{22}$/)
})

// ---------- scanning ----------

test('scan stops at a project and respects depth, ignores, and weak markers', async (t) => {
  const dir = fixture(t)
  const code = join(dir, 'code')
  makeTree(
    code,
    [
      'a/.git',
      'a/.idea',
      'a/core',
      'b/.idea',
      'c/sub/deep',
      'd/sub/deep/deeper',
      'node_modules/x',
      '.cache/y',
      'plain',
      'open/.vscode',
      'open/src',
    ],
    [
      'a/pom.xml',
      'a/core/pom.xml',
      'c/sub/deep/package.json',
      'd/sub/deep/deeper/package.json',
      'node_modules/x/package.json',
      '.cache/y/package.json',
      'plain/README.md',
    ],
  )

  const scan = await scanRoot(code, { markers: DEFAULT_MARKERS, depth: 3 })
  const realCode = realpathSync.native(code)
  assert.deepEqual(
    scan.projects.map((project) => [project.path.slice(realCode.length + 1), project.markers]),
    [
      ['a', ['git', 'idea', 'maven']],
      ['b', ['idea']],
      ['c/sub/deep', ['node']],
      ['open', ['vscode']],
    ],
  )
  assert.equal(scan.errors.length, 0)
  assert.equal(scan.truncated, false)

  const plain = scan.projects.find((project) => project.path.endsWith('plain'))
  assert.equal(plain, undefined)
})

// ---------- feature ----------

function setup(t) {
  const dir = fixture(t)
  const code = join(dir, 'code')
  makeTree(
    code,
    ['alpha/.git', 'alpha/.idea', 'alpha/core', 'beta/.idea', 'gamma', 'node_modules/dep', 'outside'],
    ['alpha/pom.xml', 'alpha/core/pom.xml', 'gamma/package.json', 'node_modules/dep/package.json'],
  )

  const configFile = join(dir, 'projects.json')
  writeFileSync(
    configFile,
    `${JSON.stringify(
      {
        roots: [{ path: code, label: '~/code' }],
        depth: 3,
        openers: [
          {
            id: 'probe',
            label: 'Probe',
            detect: { kind: 'always' },
            bin: '/usr/bin/true',
            args: ['{path}'],
          },
          {
            id: 'ghost',
            label: 'Ghost',
            detect: { kind: 'bundle', path: join(dir, 'Ghost.app') },
            bin: '/usr/bin/true',
            args: ['{path}'],
          },
        ],
      },
      null,
      2,
    )}\n`,
  )

  const launched = []
  const launch = async (bin, args) => {
    launched.push([bin, ...args])
    return { ok: true }
  }

  const projects = createProjects({
    home: dir,
    configFile,
    env: { PATH: '/usr/bin:/bin' },
    exec: fakeExec(),
    launch,
    probe: async () => false,
  })

  return { dir, code: realpathSync.native(code), configFile, projects, launched }
}

test('snapshot lists projects with git state, markers, and ranked openers', async (t) => {
  const { code, projects } = setup(t)
  const view = await projects.snapshot()

  assert.equal(view.source, 'config')
  assert.equal(view.depth, 3)
  assert.deepEqual(view.roots.map((root) => [root.label, root.exists]), [['~/code', true]])
  assert.deepEqual(view.projects.map((project) => project.name), ['alpha', 'beta', 'gamma'])
  assert.deepEqual(view.errors, [])
  assert.equal(view.truncated, false)

  const alpha = view.projects.find((project) => project.name === 'alpha')
  assert.equal(alpha.path, join(code, 'alpha'))
  assert.equal(alpha.rootLabel, '~/code')
  assert.equal(alpha.relPath, 'alpha')
  assert.deepEqual(alpha.markers, ['git', 'idea', 'maven'])
  assert.deepEqual(alpha.git, { branch: 'main', dirty: false })
  assert.equal(alpha.openers[0], 'intellij')
  assert.equal(typeof alpha.modifiedAt, 'number')
  assert.match(alpha.id, /^prj_/)

  const gamma = view.projects.find((project) => project.name === 'gamma')
  assert.equal(gamma.git, null)
  assert.equal(gamma.openers[0], 'vscode')

  const probe = view.openers.find((opener) => opener.id === 'probe')
  const ghost = view.openers.find((opener) => opener.id === 'ghost')
  assert.equal(probe.available, true)
  assert.equal(probe.command, '/usr/bin/true {path}')
  assert.equal(ghost.available, false)
  assert.match(ghost.reason, /Ghost\.app is missing/)
})

test('open validates ids, availability, and substitutes the scanned path', async (t) => {
  const { code, projects, launched } = setup(t)
  const view = await projects.snapshot()
  const alpha = view.projects.find((project) => project.name === 'alpha')

  await assert.rejects(
    () => projects.open('unknown', 'probe'),
    (error) => error.status === 404,
  )
  await assert.rejects(
    () => projects.open(alpha.id, 'unknown'),
    (error) => error.status === 404,
  )
  await assert.rejects(
    () => projects.open(alpha.id, 'ghost'),
    (error) => error.status === 409 && /Ghost/.test(error.message),
  )
  assert.equal(launched.length, 0)

  const outcome = await projects.open(alpha.id, 'probe')
  assert.equal(outcome.ok, true)
  assert.equal(outcome.project.name, 'alpha')
  assert.equal(outcome.opener.id, 'probe')
  assert.deepEqual(launched, [['/usr/bin/true', join(code, 'alpha')]])
  assert.equal(outcome.command, `/usr/bin/true ${join(code, 'alpha')}`)
})

test('includes add a folder explicitly and dedupe with roots', async (t) => {
  const { dir, code } = setup(t)
  const solo = join(dir, 'solo')
  mkdirSync(solo)
  writeFileSync(join(solo, 'pyproject.toml'), '')

  const configFile = join(dir, 'projects.json')
  writeFileSync(
    configFile,
    `${JSON.stringify({
      roots: [{ path: code, label: 'code' }],
      includes: [solo, join(code, 'gamma')],
    })}\n`,
  )

  const projects = createProjects({
    home: dir,
    configFile,
    env: { PATH: '/usr/bin:/bin' },
    exec: fakeExec(),
    launch: async () => ({ ok: true }),
    probe: async () => false,
  })

  const view = await projects.snapshot()
  const names = view.projects.map((project) => project.name)
  assert.deepEqual(names, ['alpha', 'beta', 'gamma', 'solo'])
  const gamma = view.projects.find((project) => project.name === 'gamma')
  assert.equal(gamma.included, false)
  const included = view.projects.filter((project) => project.included)
  assert.deepEqual(included.map((project) => project.name), ['solo'])
  assert.deepEqual(included[0].markers, ['python'])
})

test('a missing root is reported, not silently empty', async (t) => {
  const dir = fixture(t)
  const configFile = join(dir, 'projects.json')
  writeFileSync(configFile, `${JSON.stringify({ roots: [join(dir, 'nope')] })}\n`)

  const projects = createProjects({
    home: dir,
    configFile,
    env: { PATH: '/usr/bin:/bin' },
    launch: async () => ({ ok: true }),
    probe: async () => false,
  })
  const view = await projects.snapshot()
  assert.deepEqual(view.projects, [])
  assert.equal(view.roots[0].exists, false)
  assert.match(view.errors[0].message, /folder not found/)
})
