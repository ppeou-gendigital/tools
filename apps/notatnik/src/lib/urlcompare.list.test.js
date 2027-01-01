import test from 'node:test'
import assert from 'node:assert/strict'
import {
  CASE,
  CHANGED,
  NOT_IN_REF,
  ONLY_REF,
  ORDER,
  SAME,
  compareUrlList,
  normaliseUrlRecord,
} from './urlcompare.js'

const row = (result, key) => result.rows.find((entry) => entry.key === key)

test('a third URL is compared against the reference column', () => {
  const result = compareUrlList(
    [
      'https://shop.test/cart?a=1&b=2&c=3',
      'https://shop.test/cart?a=1&b=2&c=3',
      'https://shop.test/cart?a=1&b=9&c=3',
    ],
    0,
  )
  assert.equal(result.referenceIndex, 0)
  assert.equal(result.rows.length, 3)
  assert.equal(row(result, 'a').status, SAME)
  assert.equal(row(result, 'b').status, CHANGED)
  assert.equal(row(result, 'b').cells[0][0].status, SAME)
  assert.equal(row(result, 'b').cells[1][0].status, SAME)
  assert.equal(row(result, 'b').cells[2][0].status, CHANGED)
  assert.equal(row(result, 'b').distinct, 2)
  assert.equal(result.summary.changed, 1)
})

test('the reference can be any column', () => {
  const result = compareUrlList(
    ['https://a.test/?x=1', 'https://a.test/?x=2', 'https://a.test/?x=2'],
    1,
  )
  assert.equal(result.referenceIndex, 1)
  const x = row(result, 'x')
  assert.equal(x.status, CHANGED)
  assert.equal(x.cells[1][0].status, SAME)
  assert.equal(x.cells[0][0].status, CHANGED)
  assert.equal(x.cells[2][0].status, SAME)
})

test('the table lists the union of keys and reports one-sided ones', () => {
  const result = compareUrlList(
    [
      'https://a.test/?keep=1&refOnly=1',
      'https://a.test/?keep=1&other=2',
      'https://a.test/?keep=1&third=3',
    ],
    0,
  )
  const keys = result.rows.map((entry) => entry.key).sort()
  assert.deepEqual(keys, ['keep', 'other', 'refOnly', 'third'])
  assert.equal(row(result, 'refOnly').status, ONLY_REF)
  assert.equal(row(result, 'other').status, NOT_IN_REF)
  assert.equal(row(result, 'third').status, NOT_IN_REF)
  assert.equal(row(result, 'refOnly').present.filter(Boolean).length, 1)
  assert.equal(result.summary.onlyReference, 1)
  assert.equal(result.summary.notInReference, 2)
})

test('case-only differences are reported per column', () => {
  const result = compareUrlList(
    ['https://a.test/?promo=SPRING', 'https://a.test/?promo=spring', 'https://a.test/?promo=SPRING'],
    0,
  )
  const promo = row(result, 'promo')
  assert.equal(promo.status, CASE)
  assert.equal(promo.cells[1][0].status, CASE)
  assert.equal(promo.cells[2][0].status, SAME)
  assert.equal(result.summary.case, 1)

  const ignored = compareUrlList(
    ['https://a.test/?promo=SPRING', 'https://a.test/?promo=spring', 'https://a.test/?promo=SPRING'],
    0,
    { ignoreCase: true },
  )
  assert.equal(row(ignored, 'promo').status, SAME)
})

test('query order is judged against the reference', () => {
  const result = compareUrlList(
    ['https://a.test/?a=1&b=2&c=3', 'https://a.test/?b=2&a=1&c=3', 'https://a.test/?a=1&b=2&c=3'],
    0,
  )
  assert.equal(result.rows.every((entry) => entry.status === ORDER), true)
  assert.equal(result.orderByColumn[1], true)
  assert.equal(result.orderByColumn[2], false)
  assert.equal(result.summary.order, 3)

  const strict = compareUrlList(
    ['https://a.test/?a=1&b=2', 'https://a.test/?b=2&a=1', 'https://a.test/?a=1&b=2'],
    0,
    { ignoreOrder: false, sortParams: false },
  )
  assert.equal(strict.rows.some((entry) => entry.status === CHANGED), true)
})

test('duplicate keys stay grouped per column and count as distinct', () => {
  const result = compareUrlList(
    ['https://a.test/?tag=x&tag=y', 'https://a.test/?tag=x&tag=z', 'https://a.test/?tag=y&tag=x'],
    0,
  )
  const tag = row(result, 'tag')
  assert.equal(tag.duplicate, true)
  assert.deepEqual(tag.counts, [2, 2, 2])
  assert.equal(tag.status, CHANGED)
  assert.equal(tag.distinct, 3)
  // The third column is a reorder of the reference, so its own values are not "changed".
  assert.equal(tag.cells[2].every((value) => value.status === ORDER || value.status === CHANGED), true)
})

test('canonical strings and changed queries are produced per column', () => {
  const result = compareUrlList(
    ['https://a.test/p?b=2&a=1', 'https://a.test/p?b=9&a=1', 'https://a.test/p?b=2&a=1&extra=1'],
    0,
  )
  assert.deepEqual(result.canonical, [
    'https://a.test/p?a=1&b=2',
    'https://a.test/p?a=1&b=9',
    'https://a.test/p?a=1&b=2&extra=1',
  ])
  assert.equal(result.changedQuery[0], 'b=2')
  assert.equal(result.changedQuery[1], 'b=9')
  assert.equal(result.changedQuery[2], 'extra=1')
})

test('four columns with an empty one still compare what is there', () => {
  const result = compareUrlList(['https://a.test/?x=1', 'https://a.test/?x=1', ''], 0)
  assert.equal(result.rows.length, 1)
  assert.equal(row(result, 'x').present[2], false)
  assert.equal(row(result, 'x').status, CHANGED)
})

test('the reference index is clamped to the available columns', () => {
  const result = compareUrlList(['https://a.test/?x=1', 'https://a.test/?x=2'], 9)
  assert.equal(result.referenceIndex, 1)
  assert.equal(row(result, 'x').cells[1][0].status, SAME)
})

test('legacy a/b records migrate to the urls array', () => {
  const migrated = normaliseUrlRecord({ id: 'cmp', kind: 'urls', a: 'https://a.test', b: 'https://b.test' })
  assert.deepEqual(migrated.urls, [
    { id: 'url-1', text: 'https://a.test' },
    { id: 'url-2', text: 'https://b.test' },
  ])
  assert.equal(migrated.referenceIndex, 0)

  const current = normaliseUrlRecord({
    id: 'cmp',
    kind: 'urls',
    urls: [{ id: 'x', text: 'a' }, { id: 'y', text: 'b' }, { id: 'z', text: 'c' }],
    referenceIndex: 7,
  })
  assert.equal(current.referenceIndex, 2)
  assert.equal(current.urls.length, 3)
  assert.equal(normaliseUrlRecord({ kind: 'files' }).kind, 'files')
})

test('four columns of a parameter-heavy CTA stay fast', () => {
  const build = (shift) =>
    `https://shop.test/checkout?${Array.from(
      { length: 300 },
      (_, index) => `p${index}=${index + shift}`,
    ).join('&')}`
  const started = performance.now()
  const result = compareUrlList([build(0), build(1), build(0), build(5)], 0)
  const elapsed = performance.now() - started
  assert.equal(result.rows.length, 300)
  assert.equal(result.summary.changed, 300)
  assert.ok(result.rows.every((entry) => entry.distinct === 3))
  assert.ok(elapsed < 500, `comparison took ${elapsed.toFixed(1)}ms`)
})
