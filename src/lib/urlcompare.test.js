import test from 'node:test'
import assert from 'node:assert/strict'
import {
  CASE,
  CHANGED,
  ONLY_A,
  ONLY_B,
  ORDER,
  SAME,
  URL_COMPARE_DEFAULTS,
  compareUrls,
  highlightDiff,
} from './urlcompare.js'

const find = (result, key) => result.rows.find((row) => row.key === key)

test('compareUrls separates same, changed and one-sided parameters', () => {
  const result = compareUrls(
    'https://shop.test/checkout?selSKU=21478916&ctry=US&promo=SPRING&ref=email',
    'https://shop.test/checkout?selSKU=21478917&ctry=US&promo=SPRING&campaign=launch',
  )
  assert.equal(find(result, 'ctry').status, SAME)
  assert.equal(find(result, 'selSKU').status, CHANGED)
  assert.equal(find(result, 'ref').status, ONLY_A)
  assert.equal(find(result, 'campaign').status, ONLY_B)
  assert.equal(result.summary.changed, 1)
  assert.equal(result.summary.onlyA, 1)
  assert.equal(result.summary.onlyB, 1)
})

test('compareUrls reports order-only changes as one badge, not many changes', () => {
  const result = compareUrls('https://a.test/?a=1&b=2', 'https://a.test/?b=2&a=1')
  assert.equal(result.rows.length, 2)
  assert.equal(result.rows.every((row) => row.status === ORDER), true)
  assert.equal(result.summary.order, 2)
  assert.equal(result.summary.changed, 0)

  const strict = compareUrls('https://a.test/?a=1&b=2', 'https://a.test/?b=2&a=1', {
    ignoreOrder: false,
    sortParams: false,
  })
  assert.equal(strict.rows.some((row) => row.status === CHANGED), true)
})

test('compareUrls marks case-only differences and can ignore them', () => {
  const sensitive = compareUrls('https://a.test/?Promo=Spring', 'https://a.test/?Promo=spring')
  assert.equal(find(sensitive, 'Promo').status, CASE)

  const ignored = compareUrls('https://a.test/?Promo=Spring', 'https://a.test/?Promo=spring', {
    ignoreCase: true,
  })
  assert.equal(find(ignored, 'Promo').status, SAME)
})

test('compareUrls pairs keys that differ only by case', () => {
  const result = compareUrls('https://a.test/?UTM_Source=x', 'https://a.test/?utm_source=x')
  assert.equal(result.rows.length, 1)
  const row = result.rows[0]
  assert.equal(row.keyCase, true)
  assert.equal(row.status, CASE)
})

test('compareUrls treats duplicate keys as one row and compares as a multiset', () => {
  const same = compareUrls('https://a.test/?tag=x&tag=y', 'https://a.test/?tag=x&tag=y')
  const row = same.rows[0]
  assert.equal(row.duplicate, true)
  assert.equal(row.aCount, 2)
  assert.equal(row.status, SAME)

  const reordered = compareUrls('https://a.test/?tag=x&tag=y', 'https://a.test/?tag=y&tag=x')
  assert.equal(reordered.rows[0].status, ORDER)

  const changed = compareUrls('https://a.test/?tag=x&tag=y', 'https://a.test/?tag=x&tag=z')
  assert.equal(changed.rows[0].status, CHANGED)
})

test('compareUrls keeps encoding differences visible unless decoded', () => {
  const raw = compareUrls('https://a.test/?q=a%20b', 'https://a.test/?q=a+b', { decode: false })
  assert.equal(raw.rows[0].status, CHANGED)

  const decoded = compareUrls('https://a.test/?q=a%20b', 'https://a.test/?q=a+b')
  assert.equal(decoded.rows[0].status, SAME)
})

test('compareUrls ignores the parameters it is told to ignore', () => {
  const result = compareUrls(
    'https://a.test/?id=1&utm_source=x&utm_medium=y&keep=1',
    'https://a.test/?id=1&utm_source=z&keep=2',
    { ignoreParams: 'utm_*' },
  )
  assert.equal(result.rows.some((row) => row.key.startsWith('utm_')), false)
  assert.equal(result.ignored, 3)
  assert.equal(find(result, 'keep').status, CHANGED)
})

test('compareUrls sorts by key by default and can keep input order', () => {
  const sorted = compareUrls('https://a.test/?z=1&a=2', 'https://a.test/?z=1&a=2')
  assert.deepEqual(
    sorted.rows.map((row) => row.key),
    ['a', 'z'],
  )
  const natural = compareUrls('https://a.test/?z=1&a=2', 'https://a.test/?z=1&a=2', {
    sortParams: false,
  })
  assert.deepEqual(
    natural.rows.map((row) => row.key),
    ['z', 'a'],
  )
})

test('compareUrls diffs the URL components, including the fragment', () => {
  const result = compareUrls(
    'https://shop.test/checkout?x=1#step-2',
    'http://shop.test/checkout/summary?x=1#step-3',
  )
  const component = (id) => result.components.find((entry) => entry.id === id)
  assert.equal(component('scheme').status, CHANGED)
  assert.equal(component('host').status, SAME)
  assert.equal(component('path').status, CHANGED)
  assert.equal(component('fragment').status, CHANGED)
})

test('compareUrls compares fragment query parameters too', () => {
  const result = compareUrls('https://app.test/#/cart?sku=1&qty=2', 'https://app.test/#/cart?sku=1&qty=3')
  assert.equal(result.fragmentRows.length, 2)
  const qty = result.fragmentRows.find((row) => row.key === 'qty')
  assert.equal(qty.status, CHANGED)
})

test('compareUrls builds canonical and changed-only strings', () => {
  const result = compareUrls(
    'https://a.test/p?b=2&a=1&c=3',
    'https://a.test/p?b=9&a=1&c=3',
    URL_COMPARE_DEFAULTS,
  )
  assert.equal(result.canonical.a, 'https://a.test/p?a=1&b=2&c=3')
  assert.equal(result.changedQuery.a, 'b=2')
  assert.equal(result.changedQuery.b, 'b=9')
})

test('highlightDiff marks only the differing stretch', () => {
  const spans = highlightDiff('plans_cart_21478916', 'plans_cart_21478915')
  const changed = spans.a.filter((span) => span.changed).map((span) => span.text)
  assert.deepEqual(changed, ['6'])
  assert.equal(spans.a.map((span) => span.text).join(''), 'plans_cart_21478916')

  const caseOnly = highlightDiff('Spring', 'spring', { ignoreCase: true })
  assert.equal(caseOnly.a.some((span) => span.changed), false)
})

test('changed parameter values carry their own side of the highlight', () => {
  const result = compareUrls('https://a.test/?sku=21478916', 'https://a.test/?sku=21478917')
  const row = result.rows[0]
  const changedA = row.aValues[0].spans.filter((span) => span.changed).map((span) => span.text)
  const changedB = row.bValues[0].spans.filter((span) => span.changed).map((span) => span.text)
  assert.deepEqual(changedA, ['6'])
  assert.deepEqual(changedB, ['7'])
})

test('compareUrls survives empty and malformed input', () => {
  const empty = compareUrls('', '')
  assert.equal(empty.empty, true)
  const oneSided = compareUrls('https://a.test/?a=1', '')
  assert.equal(oneSided.rows[0].status, ONLY_A)
  const malformed = compareUrls('https://a.test/?q=%zz', 'https://a.test/?q=%zz')
  assert.equal(malformed.rows[0].status, SAME)
})

test('compareUrls stays fast on a parameter-heavy CTA', () => {
  const build = (shift) =>
    `https://shop.test/checkout?${Array.from({ length: 300 }, (_, index) => `p${index}=${index + shift}`).join('&')}`
  const started = performance.now()
  const result = compareUrls(build(0), build(1))
  const elapsed = performance.now() - started
  assert.equal(result.rows.length, 300)
  assert.equal(result.summary.changed, 300)
  assert.ok(elapsed < 500, `comparison took ${elapsed.toFixed(1)}ms`)
})
