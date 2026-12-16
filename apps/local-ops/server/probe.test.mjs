import test from 'node:test'
import assert from 'node:assert/strict'
import { parseEtime, probeTcp } from './probe.mjs'

test('parses ps etime formats', () => {
  assert.equal(parseEtime('05'), 5000)
  assert.equal(parseEtime('02:03'), (2 * 60 + 3) * 1000)
  assert.equal(parseEtime('01:02:03'), ((1 * 60 + 2) * 60 + 3) * 1000)
  assert.equal(parseEtime('2-01:02:03'), ((2 * 24 + 1) * 60 * 60 + 2 * 60 + 3) * 1000)
  assert.equal(parseEtime(''), null)
  assert.equal(parseEtime('n/a'), null)
})

test('tcp probe is false for a closed port', async () => {
  assert.equal(await probeTcp({ port: 1, timeoutMs: 300 }), false)
})
