import test from 'node:test'
import assert from 'node:assert/strict'
import { assertArgv, validateParams } from './validate.mjs'

const params = [
  { name: 'env', type: 'select', options: ['dev', 'stage'], default: 'dev' },
  { name: 'date', type: 'date', required: true },
  { name: 'rows', type: 'number', default: 100, min: 1, max: 1000 },
  { name: 'dryRun', type: 'bool', default: true },
]

test('fills defaults and accepts valid values', () => {
  const result = validateParams(params, { date: '2026-12-11' })
  assert.equal(result.ok, true)
  assert.deepEqual(result.values, {
    env: 'dev',
    date: '2026-12-11',
    rows: 100,
    dryRun: true,
  })
})

test('rejects a required value that is missing', () => {
  const result = validateParams(params, {})
  assert.equal(result.ok, false)
  assert.equal(result.errors.date, 'Required')
})

test('rejects a value outside a select', () => {
  const result = validateParams(params, { env: 'prod', date: '2026-12-11' })
  assert.equal(result.ok, false)
  assert.equal(result.errors.env, 'Not an allowed value')
})

test('rejects a malformed date', () => {
  for (const date of ['11/12/2026', '2026-13-01', 'yesterday', '2026-1-1']) {
    const result = validateParams(params, { date })
    assert.equal(result.ok, false, `accepted ${date}`)
  }
})

test('enforces number bounds and type', () => {
  assert.equal(validateParams(params, { date: '2026-12-11', rows: 0 }).errors.rows, 'Minimum 1')
  assert.equal(validateParams(params, { date: '2026-12-11', rows: 5000 }).errors.rows, 'Maximum 1000')
  assert.equal(validateParams(params, { date: '2026-12-11', rows: 'many' }).errors.rows, 'Not a number')
})

test('bool params are real booleans, not strings', () => {
  const result = validateParams(params, { date: '2026-12-11', dryRun: false })
  assert.equal(result.values.dryRun, false)
})

test('text params honour pattern and length', () => {
  const spec = [{ name: 'branch', type: 'text', pattern: '^[a-z0-9-]+$', maxLength: 8 }]
  assert.equal(validateParams(spec, { branch: 'main-1' }).ok, true)
  assert.equal(validateParams(spec, { branch: 'main_1' }).ok, false)
  assert.equal(validateParams(spec, { branch: 'a'.repeat(9) }).ok, false)
})

test('argv must be a non-empty list of strings', () => {
  assert.deepEqual(assertArgv(['echo', 'hi']), ['echo', 'hi'])
  assert.throws(() => assertArgv([]))
  assert.throws(() => assertArgv(['echo', null]))
  assert.throws(() => assertArgv(['echo', 'a\u0000b']))
})
