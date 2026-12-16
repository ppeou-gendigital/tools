import test from 'node:test'
import assert from 'node:assert/strict'
import {
  addFolder,
  argvToText,
  cleanForm,
  displayFolder,
  errorIndex,
  formSnapshot,
  isDirty,
  markerNames,
  pathKey,
  removeAt,
  rowErrors,
  splitList,
  summarizeConfig,
  textToArgv,
} from './projectConfig.js'

function baseForm() {
  return {
    roots: [{ path: '~/codes', label: '~/codes', exists: true }],
    includes: [],
    depth: 3,
    ignores: ['node_modules', 'dist'],
    ignoreDefaults: true,
    markers: [
      {
        id: 'git',
        label: 'Git',
        kind: 'any',
        names: ['.git'],
        color: 'orange',
        weight: 10,
        strength: 'strong',
        openers: ['vscode'],
        inherited: true,
      },
    ],
    openers: [
      {
        id: 'vscode',
        label: 'VS Code',
        icon: 'vscode',
        color: 'blue',
        rank: 10,
        handler: 'spawn',
        bin: 'code',
        args: ['{path}'],
        detect: { kind: 'binary', names: ['code'], paths: [], path: '' },
        inherited: true,
      },
    ],
  }
}

test('splitList trims, splits, and dedupes marker names', () => {
  assert.deepEqual(splitList('*.xcodeproj, *.xcworkspace\n*.xcodeproj'), [
    '*.xcodeproj',
    '*.xcworkspace',
  ])
  assert.deepEqual(splitList(''), [])
  assert.deepEqual(splitList(undefined), [])
})

test('argv text round-trips one argument per line', () => {
  const args = ['--open-project', '{path}', '-n']
  assert.deepEqual(textToArgv(argvToText(args)), args)
  assert.deepEqual(textToArgv('  {path}  \n\n'), ['{path}'])
})

test('addFolder rejects empty and duplicate paths, including ~ forms', () => {
  const list = [{ path: '~/codes', label: '' }]
  assert.match(addFolder(list, '  ').error, /path/i)

  const duplicate = addFolder(list, '~/codes/')
  assert.match(duplicate.error, /already/)
  assert.equal(duplicate.list.length, 1)

  const added = addFolder(list, '/tmp/work', 'Work')
  assert.equal(added.error, '')
  assert.deepEqual(added.list[1], { path: '/tmp/work', label: 'Work' })
  assert.equal(pathKey('/tmp/work///'), '/tmp/work')
})

test('removeAt drops the row without touching the others', () => {
  assert.deepEqual(removeAt([{ path: 'a' }, { path: 'b' }], 0), [{ path: 'b' }])
})

test('cleanForm strips UI annotations and keeps the editable shape', () => {
  const form = baseForm()
  form.roots[0].exists = false
  form.markers[0].inherited = false
  form.openers[0].available = true
  form.openers[0].reason = 'not installed'

  const clean = cleanForm(form)
  assert.deepEqual(clean.roots, [{ path: '~/codes', label: '~/codes' }])
  assert.equal(clean.markers[0].inherited, undefined)
  assert.equal(clean.openers[0].available, undefined)
  assert.equal(clean.openers[0].reason, undefined)
  assert.deepEqual(clean.openers[0].detect, { kind: 'binary', names: ['code'] })
})

test('cleanForm omits empty detector lists so defaults are not rewritten', () => {
  const clean = cleanForm({
    ...baseForm(),
    openers: [
      {
        id: 'openchamber',
        label: 'OpenChamber',
        icon: 'dashboard',
        color: 'orange',
        rank: 41,
        handler: 'openchamber',
        detect: { kind: 'openchamber', names: [], paths: [], path: '' },
      },
    ],
  })
  assert.deepEqual(clean.openers[0].detect, { kind: 'openchamber' })
})

test('dirty comparison ignores annotations but sees real edits', () => {
  const baseline = baseForm()
  const annotated = structuredClone(baseline)
  annotated.roots[0].exists = false
  annotated.markers[0].inherited = false
  annotated.openers[0].available = true

  assert.equal(isDirty(annotated, baseline), false)
  assert.equal(formSnapshot(annotated), formSnapshot(baseline))

  annotated.depth = 2
  assert.equal(isDirty(annotated, baseline), true)
})

test('errorIndex keeps the first message per field and rowErrors strips prefixes', () => {
  const index = errorIndex([
    { field: 'markers[1].label', message: 'Label is required' },
    { field: 'markers[1].id', message: 'Bad id' },
    { field: 'markers[1].label', message: 'second message' },
    { field: 'depth', message: 'Depth must be 1-5' },
  ])

  assert.equal(index['markers[1].label'], 'Label is required')
  assert.equal(index.depth, 'Depth must be 1-5')
  assert.deepEqual(rowErrors(index, 'markers', 1), {
    label: 'Label is required',
    id: 'Bad id',
  })
})

test('markerNames accepts the single-name shortcut', () => {
  assert.deepEqual(markerNames({ name: '.git' }), ['.git'])
  assert.deepEqual(markerNames({ names: ['a', 'b'] }), ['a', 'b'])
  assert.deepEqual(markerNames({}), [])
})

test('displayFolder prefers the label and falls back on the path', () => {
  assert.equal(displayFolder({ label: 'Work', path: '/x' }), 'Work')
  assert.equal(displayFolder({ label: '', path: '/x' }), '/x')
  assert.equal(displayFolder({}), '—')
})

test('summarizeConfig counts roots, includes, and depth', () => {
  const view = {
    form: {
      roots: [{ path: '/a' }, { path: '/b' }],
      includes: [{ path: '/c' }],
      depth: 4,
    },
  }
  assert.equal(summarizeConfig(view), '2 roots · 1 included · depth 4')
  assert.equal(summarizeConfig(null), '')
})
