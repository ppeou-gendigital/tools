import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createJobRunner, HttpError } from './jobs.mjs'

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function setup() {
  const dir = mkdtempSync(join(tmpdir(), 'local-ops-test-'))
  const runner = createJobRunner({ logDir: join(dir, 'logs'), env: process.env, cwd: dir })
  return { dir, runner }
}

test('captures output and a non-zero exit code', async () => {
  const { dir, runner } = setup()
  const job = runner.run(
    {
      id: 'echo',
      label: 'Echo',
      bin: process.execPath,
      cwd: dir,
      params: [],
      args: () => ['-e', 'console.log("hello"); console.error("oops"); process.exit(3)'],
    },
    {},
  )

  await wait(500)
  const snapshot = runner.get(job.id, 50)
  assert.equal(snapshot.status, 'failed')
  assert.equal(snapshot.exitCode, 3)
  assert.ok(snapshot.lines.includes('hello'))
  assert.ok(snapshot.lines.includes('oops'))
})

test('a missing binary fails once instead of crashing the runner', async () => {
  const { dir, runner } = setup()
  const job = runner.run(
    { id: 'missing', label: 'Missing', bin: '/definitely/not/here', cwd: dir, params: [], args: () => [] },
    {},
  )

  await wait(400)
  const snapshot = runner.get(job.id, 50)
  assert.equal(snapshot.status, 'failed')
  assert.equal(snapshot.exitCode, -1)
  assert.equal(snapshot.lines.filter((line) => line.startsWith('spawn failed')).length, 1)
})

test('refuses a second run of the same action', async () => {
  const { dir, runner } = setup()
  const action = {
    id: 'slow',
    label: 'Slow',
    bin: process.execPath,
    cwd: dir,
    params: [],
    args: () => ['-e', 'setTimeout(() => {}, 5000)'],
  }

  const job = runner.run(action, {})
  assert.throws(() => runner.run(action, {}), (error) => error instanceof HttpError && error.status === 409)

  runner.cancelById(job.id)
  await wait(600)
  assert.equal(runner.get(job.id, 10).status, 'cancelled')
})

test('validates parameters before spawning', () => {
  const { dir, runner } = setup()
  const action = {
    id: 'checked',
    label: 'Checked',
    bin: process.execPath,
    cwd: dir,
    params: [{ name: 'date', type: 'date', required: true }],
    args: (values) => ['-e', 'process.exit(0)', values.date],
  }

  assert.throws(
    () => runner.run(action, { date: 'nope' }),
    (error) => error instanceof HttpError && error.status === 400,
  )
})
