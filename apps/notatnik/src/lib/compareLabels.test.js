import test from 'node:test'
import assert from 'node:assert/strict'
import {
  compareSources,
  compareTabTitle,
  compareTooltip,
  sourceLabel,
  sourceShortLabel,
  sourcePath,
  sourceTooltip,
} from './compareLabels.js'

test('URL sources use host and path, not the page title', () => {
  const prod = {
    title: 'LifeLock Core Identity Theft Protection',
    url: 'https://us.norton.com/products/lifelock',
  }
  const stage = {
    title: 'LifeLock Core Identity Theft Protection',
    url: 'https://us-stage.norton.com/products/lifelock',
  }
  assert.equal(sourcePath(prod), 'us.norton.com/products/lifelock')
  assert.equal(sourcePath(stage), 'us-stage.norton.com/products/lifelock')
  assert.notEqual(sourceLabel(prod), sourceLabel(stage))
})

test('tab labels keep the host and the last path segments', () => {
  assert.equal(
    sourceShortLabel({
      title: 'index.md',
      url: 'https://raw.githubusercontent.com/mdn/content/main/files/en-us/web/api/fetch_api/index.md',
    }),
    'raw.githubusercontent.com/…/fetch_api/index.md',
  )
  assert.equal(
    sourceShortLabel({ title: 'Config', url: 'https://stage.example.com/api/config?v=2' }),
    'stage.example.com/api/config?v=2',
  )
  assert.equal(sourceShortLabel({ title: 'app.js', path: 'src/app.js' }), 'src/app.js')
  assert.equal(sourceShortLabel({ title: 'app.js', path: 'packages/web/src/deep/app.js' }), '/…/deep/app.js')
})

test('the final URL wins over the requested URL', () => {
  const source = {
    title: 'Redirected',
    url: 'https://example.com/old',
    meta: { finalUrl: 'https://example.com/new/page' },
  }
  assert.equal(sourcePath(source), 'example.com/new/page')
})

test('file sources fall back to the workspace path', () => {
  assert.equal(sourcePath({ title: 'app.js', path: 'src/app.js' }), 'src/app.js')
  assert.equal(
    sourcePath({ title: 'app.js', path: 'src/app.js', url: 'https://cdn.example.com/app.js' }),
    'cdn.example.com/app.js',
  )
})

test('two sources with the same title but different URLs stay distinct', () => {
  const spec = {
    left: { title: 'Config', url: 'https://prod.example.com/api/config' },
    right: { title: 'Config', url: 'https://stage.example.com/api/config' },
  }
  assert.equal(
    compareTabTitle(spec),
    'prod.example.com/api/config ↔ stage.example.com/api/config',
  )
})

test('multi-source titles and tooltips list every source', () => {
  const spec = {
    sources: [
      { title: 'app.js', path: 'src/app.js', text: '' },
      {
        title: 'API',
        url: 'https://api.example.com/users',
        meta: {
          status: 200,
          statusText: 'OK',
          contentType: 'application/json',
          fetchMode: 'local-ops',
        },
      },
      { title: 'Clipboard', text: '' },
    ],
  }
  assert.equal(compareSources(spec).length, 3)
  assert.equal(compareTabTitle(spec), 'src/app.js +2')

  const tooltip = compareTooltip(spec)
  assert.match(tooltip, /1\. app\.js/)
  assert.match(tooltip, /src\/app\.js/)
  assert.match(tooltip, /https:\/\/api\.example\.com\/users/)
  assert.match(tooltip, /200 OK/)
  assert.match(tooltip, /application\/json/)
  assert.match(tooltip, /local-ops/)
  assert.match(tooltip, /3\. Clipboard/)
})

test('local files do not show network metadata', () => {
  const tooltip = sourceTooltip(
    { kind: 'doc', title: 'app.js', path: 'src/app.js', meta: { fetchedAt: Date.now() } },
    1,
  )
  assert.doesNotMatch(tooltip, /fetched/)
  assert.match(tooltip, /2\. app\.js/)
  assert.match(tooltip, /src\/app\.js/)
})

test('redirects and tab extraction details appear in tooltips', () => {
  const source = {
    title: 'Docs',
    tabUrl: 'https://example.com/docs',
    meta: {
      finalUrl: 'https://example.com/docs/v2',
      status: 301,
      contentType: 'text/html',
      fetchMode: 'tab',
    },
    tabExtract: 'dom',
  }
  const tooltip = sourceTooltip(source, 0)
  assert.match(tooltip, /^1\. Docs/)
  assert.match(tooltip, /https:\/\/example\.com\/docs/)
  assert.match(tooltip, /→ https:\/\/example\.com\/docs\/v2/)
  assert.match(tooltip, /301/)
  assert.match(tooltip, /rendered DOM/)
})

test('missing metadata and malformed URLs never throw', () => {
  assert.equal(sourcePath({ title: 'Clipboard' }), 'Clipboard')
  assert.equal(sourcePath({ title: 'Bad', url: 'not a url' }), 'Bad')
  assert.equal(compareTabTitle(null), 'Compare')
  assert.equal(compareTooltip(null), 'Comparison')
})

test('URL compare tabs are named after their hosts', () => {
  const spec = {
    kind: 'urls',
    a: 'https://shop.example.com/checkout?sku=1',
    b: 'https://shop.example.org/checkout?sku=1',
  }
  assert.equal(compareTabTitle(spec), 'shop.example.com ↔ shop.example.org')
  assert.match(compareTooltip(spec), /A: https:\/\/shop\.example\.com\/checkout\?sku=1/)
  assert.match(compareTooltip(spec), /B: https:\/\/shop\.example\.org\/checkout\?sku=1/)

  const empty = compareTabTitle({ kind: 'urls', a: '', b: '/checkout?sku=2' })
  assert.equal(empty, 'empty ↔ /checkout')
  assert.equal(compareTabTitle({ kind: 'urls', a: '', b: '' }), 'URL compare')
})
