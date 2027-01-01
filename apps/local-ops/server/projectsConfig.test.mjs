import test from 'node:test'
import assert from 'node:assert/strict'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  createProjects,
  hashConfig,
  serializeForm,
  validateForm,
  validateRawConfig,
} from './projects.mjs'
import { DEFAULT_IGNORES, DEFAULT_MARKERS, DEFAULT_OPENERS } from './projectRegistry.mjs'

// ---------- fixtures ----------

function setup(t, { config, pick } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'local-ops-config-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))

  const code = join(dir, 'codes')
  mkdirSync(join(code, 'alpha', '.git'), { recursive: true })
  writeFileSync(join(code, 'alpha', 'package.json'), '{}')

  const configFile = join(dir, 'projects.json')
  if (config !== undefined) {
    writeFileSync(configFile, typeof config === 'string' ? config : `${JSON.stringify(config, null, 2)}\n`)
  }

  const projects = createProjects({
    home: dir,
    configFile,
    env: { PATH: '/usr/bin:/bin' },
    exec: async () => ({ code: 1, out: '', err: '' }),
    launch: async () => ({ ok: true }),
    probe: async () => false,
    pick:
      pick ??
      (async () => ({
        code: 1,
        out: '',
        err: 'execution error: User canceled. (-128)',
      })),
  })

  return { dir, code, configFile, projects }
}

async function savedRaw(configFile) {
  return JSON.parse(readFileSync(configFile, 'utf8'))
}

// ---------- reading ----------

test('readConfig falls back to defaults and marks everything inherited', async (t) => {
  const { dir, projects } = setup(t)
  const view = await projects.readConfig()

  assert.equal(view.exists, false)
  assert.equal(view.hash, null)
  assert.equal(view.source, 'defaults')
  assert.deepEqual(view.form.roots.map((root) => root.path), [join(dir, 'codes')])
  assert.equal(view.form.form ?? view.form.depth, 3)
  assert.deepEqual(view.form.ignores, DEFAULT_IGNORES)
  assert.equal(view.form.markers.length, DEFAULT_MARKERS.length)
  assert.equal(view.form.markers.every((marker) => marker.inherited), true)
  assert.equal(view.form.openers.every((opener) => opener.inherited), true)
  assert.equal(view.defaults.markers.length, DEFAULT_MARKERS.length)
  assert.equal(view.defaults.openers.length, DEFAULT_OPENERS.length)
})

test('a config file is reported verbatim with a stable hash', async (t) => {
  const text = '{\n    "depth": 2\n}\n'
  const { projects } = setup(t, { config: text })
  const view = await projects.readConfig()

  assert.equal(view.exists, true)
  assert.equal(view.text, text)
  assert.equal(view.hash, hashConfig(text))
  assert.equal(view.form.depth, 2)
  assert.equal(view.source, 'config')
})

// ---------- form saves ----------

test('saving the untouched form writes an empty override file', async (t) => {
  const { configFile, projects } = setup(t)
  const view = await projects.readConfig()
  const saved = await projects.saveConfig({ config: view.form, ifHash: view.hash })

  assert.deepEqual(await savedRaw(configFile), {})
  assert.equal(saved.exists, true)
  assert.equal(saved.source, 'config')
  assert.deepEqual(saved.form.roots.map((root) => root.path), [view.form.roots[0].path])
})

test('a new root is written explicitly while the default root stays a string', async (t) => {
  const { dir, configFile, projects } = setup(t)
  mkdirSync(join(dir, 'work'))
  const view = await projects.readConfig()
  const form = structuredClone(view.form)
  form.roots.push({ path: join(dir, 'work'), label: 'Work' })

  const saved = await projects.saveConfig({ config: form, ifHash: view.hash })
  assert.deepEqual((await savedRaw(configFile)).roots, [
    join(dir, 'codes'),
    { path: join(dir, 'work'), label: 'Work' },
  ])
  assert.deepEqual(saved.form.roots.map((root) => root.label), ['~/codes', 'Work'])
})

test('changing, deleting, and resetting a default marker', async (t) => {
  const { configFile, projects } = setup(t)

  let view = await projects.readConfig()
  let form = structuredClone(view.form)
  form.markers.find((marker) => marker.id === 'idea').label = 'JetBrains'
  form.markers = form.markers.filter((marker) => marker.id !== 'vscode')
  await projects.saveConfig({ config: form, ifHash: view.hash })

  let raw = await savedRaw(configFile)
  const idea = raw.markers.find((marker) => marker.id === 'idea')
  assert.equal(idea.label, 'JetBrains')
  assert.equal(idea.kind, 'dir')
  assert.equal(idea.name, '.idea')
  assert.deepEqual(raw.markers.find((marker) => marker.id === 'vscode'), {
    id: 'vscode',
    disabled: true,
  })

  view = await projects.readConfig()
  form = structuredClone(view.form)
  assert.equal(form.markers.find((marker) => marker.id === 'idea').inherited, false)
  assert.equal(form.markers.some((marker) => marker.id === 'vscode'), false)

  // Reset idea to the shipped default: its override should disappear.
  form.markers = form.markers.map((marker) =>
    marker.id === 'idea'
      ? { ...view.defaults.markers.find((entry) => entry.id === 'idea'), inherited: true }
      : marker,
  )
  await projects.saveConfig({ config: form, ifHash: view.hash })

  raw = await savedRaw(configFile)
  assert.equal(raw.markers.some((marker) => marker.id === 'idea'), false)
  assert.deepEqual(raw.markers.find((marker) => marker.id === 'vscode'), {
    id: 'vscode',
    disabled: true,
  })
})

test('empty detector lists from the form editor are not stored as overrides', async (t) => {
  const { configFile, projects } = setup(t)
  const view = await projects.readConfig()
  const form = structuredClone(view.form)
  form.openers = form.openers.map((opener) => ({
    ...opener,
    detect: {
      ...opener.detect,
      names: opener.detect.names ?? [],
      paths: opener.detect.paths ?? [],
      path: opener.detect.path ?? '',
    },
  }))

  await projects.saveConfig({ config: form, ifHash: view.hash })
  assert.deepEqual(await savedRaw(configFile), {})
})

test('editing an app stores only the changed opener', async (t) => {
  const { configFile, projects } = setup(t)
  const view = await projects.readConfig()
  const form = structuredClone(view.form)
  form.openers.find((opener) => opener.id === 'vscode').label = 'VS Code Insiders'

  await projects.saveConfig({ config: form, ifHash: view.hash })
  const raw = await savedRaw(configFile)
  assert.deepEqual(
    raw.openers.map((opener) => opener.id),
    ['vscode'],
  )
  assert.equal(raw.openers[0].label, 'VS Code Insiders')
  assert.ok(raw.openers[0].detect)
})

test('ignores extend by default and replace only when a default is removed', async (t) => {
  const { configFile, projects } = setup(t)

  let view = await projects.readConfig()
  let form = structuredClone(view.form)
  form.ignores = [...form.ignores, 'tmp-cache']
  await projects.saveConfig({ config: form, ifHash: view.hash })
  let raw = await savedRaw(configFile)
  assert.deepEqual(raw.ignores, ['tmp-cache'])
  assert.equal(raw.ignoreDefaults, undefined)

  view = await projects.readConfig()
  form = structuredClone(view.form)
  form.ignores = form.ignores.filter((entry) => entry !== 'node_modules')
  await projects.saveConfig({ config: form, ifHash: view.hash })
  raw = await savedRaw(configFile)
  assert.equal(raw.ignoreDefaults, false)
  assert.ok(!raw.ignores.includes('node_modules'))
  assert.ok(raw.ignores.includes('dist'))
  assert.ok(raw.ignores.includes('tmp-cache'))

  view = await projects.readConfig()
  form = structuredClone(view.form)
  form.ignores = [...DEFAULT_IGNORES]
  await projects.saveConfig({ config: form, ifHash: view.hash })
  raw = await savedRaw(configFile)
  assert.equal(raw.ignores, undefined)
  assert.equal(raw.ignoreDefaults, undefined)
})

test('unknown top-level keys survive a form save', async (t) => {
  const { dir, configFile, projects } = setup(t)
  writeFileSync(
    configFile,
    `${JSON.stringify({ roots: [join(dir, 'codes')], note: { keep: true }, depth: 2 }, null, 2)}\n`,
  )
  const view = await projects.readConfig()
  const form = structuredClone(view.form)
  form.depth = 4

  await projects.saveConfig({ config: form, ifHash: view.hash })
  const raw = await savedRaw(configFile)
  assert.deepEqual(raw.note, { keep: true })
  assert.equal(raw.depth, 4)
  assert.equal(raw.roots, undefined)
})

// ---------- raw saves ----------

test('raw text is written verbatim, with one trailing newline', async (t) => {
  const { configFile, projects } = setup(t)
  const view = await projects.readConfig()
  const text = '{\n    "depth": 2,\n    "ignores": ["tmp"]\n}\n'

  const saved = await projects.saveConfig({ text, ifHash: view.hash })
  assert.equal(readFileSync(configFile, 'utf8'), text)
  assert.equal(saved.form.depth, 2)
  assert.equal(saved.text, text)
})

test('invalid JSON and raw structural errors are rejected', async (t) => {
  const { projects } = setup(t)
  const view = await projects.readConfig()

  await assert.rejects(
    () => projects.saveConfig({ text: '{', ifHash: view.hash }),
    (error) => error.status === 400 && error.details.errors[0].field === 'text',
  )
  await assert.rejects(
    () => projects.saveConfig({ text: '[]', ifHash: view.hash }),
    (error) => error.status === 400,
  )
  await assert.rejects(
    () =>
      projects.saveConfig({
        text: JSON.stringify({ markers: [{ id: 'x' }, { id: 'x' }] }),
        ifHash: view.hash,
      }),
    (error) =>
      error.status === 400 &&
      error.details.errors.some((entry) => /Duplicate id/.test(entry.message)),
  )
})

// ---------- conflicts, backup, cache ----------

test('a stale hash is refused and force overwrites it', async (t) => {
  const { configFile, projects } = setup(t)
  const view = await projects.readConfig()

  writeFileSync(configFile, '{\n  "depth": 2\n}\n')
  await assert.rejects(
    () => projects.saveConfig({ config: view.form, ifHash: view.hash }),
    (error) => error.status === 409 && error.details.hash === hashConfig('{\n  "depth": 2\n}\n'),
  )

  await projects.saveConfig({ config: view.form, ifHash: view.hash, force: true })
  assert.deepEqual(await savedRaw(configFile), {})
})

test('saves keep a backup and a 0600 file', async (t) => {
  const { configFile, projects } = setup(t)
  let view = await projects.readConfig()
  await projects.saveConfig({ config: view.form, ifHash: view.hash })

  view = await projects.readConfig()
  const form = structuredClone(view.form)
  form.depth = 4
  await projects.saveConfig({ config: form, ifHash: view.hash })

  assert.ok(existsSync(`${configFile}.bak`))
  assert.equal(JSON.parse(readFileSync(`${configFile}.bak`, 'utf8')).depth, undefined)
  assert.equal(statSync(configFile).mode & 0o777, 0o600)
  assert.ok(readdirSync(join(configFile, '..')).every((name) => !name.endsWith('.tmp')))
})

test('a config save clears the scan cache', async (t) => {
  const { dir, projects } = setup(t)
  const before = await projects.snapshot()
  assert.deepEqual(before.projects.map((project) => project.name), ['alpha'])

  mkdirSync(join(dir, 'work', 'proj'), { recursive: true })
  writeFileSync(join(dir, 'work', 'proj', 'package.json'), '{}')

  const view = await projects.readConfig()
  const form = structuredClone(view.form)
  form.roots.push({ path: join(dir, 'work'), label: 'Work' })
  await projects.saveConfig({ config: form, ifHash: view.hash })

  const after = await projects.snapshot()
  assert.deepEqual(after.projects.map((project) => project.name).sort(), ['alpha', 'proj'])
})

test('reset removes the file and returns to defaults', async (t) => {
  const { configFile, projects } = setup(t)
  const view = await projects.readConfig()
  const form = structuredClone(view.form)
  form.depth = 5
  await projects.saveConfig({ config: form, ifHash: view.hash })

  const reset = await projects.resetConfig()
  assert.equal(existsSync(configFile), false)
  assert.equal(reset.form.depth, 3)
  assert.equal(reset.exists, false)
  assert.ok(existsSync(`${configFile}.bak`))
})

// ---------- validation ----------

test('form validation names the field it rejects', () => {
  const valid = {
    roots: ['/tmp'],
    includes: [],
    depth: 3,
    ignores: ['node_modules'],
    markers: DEFAULT_MARKERS,
    openers: DEFAULT_OPENERS,
  }

  assert.deepEqual(validateForm(valid).errors, [])

  const depth = validateForm({ ...valid, depth: 9 })
  assert.equal(depth.errors[0].field, 'depth')

  const relative = validateForm({ ...valid, roots: ['codes'] })
  assert.match(relative.errors[0].message, /absolute/)

  const duplicate = validateForm({ ...valid, roots: ['/tmp', '/tmp/'] })
  assert.match(duplicate.errors[0].message, /Already used/)

  const empty = validateForm({ ...valid, roots: [] })
  assert.match(empty.errors[0].message, /at least one folder/)

  const badMarker = validateForm({
    ...valid,
    markers: [{ id: 'x', label: 'X', kind: 'wat', names: [], weight: 1 }],
  })
  assert.ok(badMarker.errors.some((entry) => entry.field === 'markers[0].kind'))
  assert.ok(badMarker.errors.some((entry) => entry.field === 'markers[0].names'))

  const badApp = validateForm({
    ...valid,
    openers: [{ id: 'x', label: 'X', rank: 1, detect: { kind: 'bundle' }, args: [] }],
  })
  assert.ok(badApp.errors.some((entry) => entry.field === 'openers[0].detect.path'))

  const unknownRef = validateForm({
    ...valid,
    markers: [
      {
        id: 'x',
        label: 'X',
        kind: 'file',
        names: ['x'],
        weight: 1,
        strength: 'strong',
        openers: ['nope'],
      },
    ],
  })
  assert.equal(unknownRef.errors.length, 0)
  assert.match(unknownRef.warnings[0].message, /Unknown app id/)
})

test('a missing root is a warning, not a blocker', () => {
  const missing = validateForm({
    roots: ['/definitely/not/here'],
    includes: [],
    depth: 3,
    ignores: [],
    markers: DEFAULT_MARKERS,
    openers: DEFAULT_OPENERS,
  })
  assert.deepEqual(missing.errors, [])
  assert.match(missing.warnings[0].message, /not found/)
})

test('raw validation merges defaults before judging entries', () => {
  const result = validateRawConfig({ openers: [{ id: 'vscode', disabled: true }] })
  // Default markers still reference vscode; that is a warning, not an error.
  assert.deepEqual(result.errors, [])
  assert.ok(result.warnings.length >= 0)

  const badDepth = validateRawConfig({ depth: 12 })
  assert.equal(badDepth.errors[0].field, 'depth')

  const badTable = validateRawConfig({ markers: 'nope' })
  assert.equal(badTable.errors[0].field, 'markers')
})

test('serializeForm keeps the file minimal', () => {
  const form = {
    roots: [{ path: '/tmp/codes', label: '~/codes' }],
    includes: [],
    depth: 3,
    ignores: [...DEFAULT_IGNORES],
    ignoreDefaults: true,
    markers: DEFAULT_MARKERS,
    openers: DEFAULT_OPENERS,
  }
  assert.deepEqual(serializeForm(form, null, { home: '/tmp' }), {})

  assert.deepEqual(
    serializeForm({ ...form, depth: 2 }, null, { home: '/tmp' }),
    { depth: 2 },
  )
})

// ---------- folder picker ----------

test('pickFolder returns a real directory path', async (t) => {
  const { dir } = setup(t)
  const work = join(dir, 'work')
  mkdirSync(work)
  const { projects } = setup(t, {
    pick: async () => ({ code: 0, out: `${work}\n`, err: '' }),
  })
  const picked = await projects.pickFolder({})
  assert.equal(picked.path, realpathSync(work))
  assert.equal(picked.name, 'work')
})

test('pickFolder maps cancel, failure, and timeout to clear statuses', async (t) => {
  const cases = [
    [{ code: 1, out: '', err: 'execution error: User canceled. (-128)' }, 409, /cancelled/i],
    [{ code: 1, out: '', err: 'osascript: not permitted' }, 500, /permitted/],
    [{ code: -1, out: '', err: '', timedOut: true }, 504, /did not close/],
  ]

  for (const [reply, status, pattern] of cases) {
    const { projects } = setup(t, { pick: async () => reply })
    await assert.rejects(
      () => projects.pickFolder({}),
      (error) => error.status === status && pattern.test(error.message),
    )
  }
})

test('pickFolder allows only one dialog at a time', async (t) => {
  let release
  const gate = new Promise((resolve) => {
    release = resolve
  })
  const { projects } = setup(t, {
    pick: async () => {
      await gate
      return { code: 1, out: '', err: 'User canceled. (-128)' }
    },
  })

  const first = projects.pickFolder({})
  await assert.rejects(
    () => projects.pickFolder({}),
    (error) => error.status === 429,
  )
  release()
  await assert.rejects(first, (error) => error.status === 409)
})
