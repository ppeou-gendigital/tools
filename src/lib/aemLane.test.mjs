import test from 'node:test'
import assert from 'node:assert/strict'
import { AEM_GROUP_ORDER, AEM_LANE_GROUPS, aemLane } from './aemLane.js'

const PAGE =
  'https://author.example.com/editor.html/content/mysite/us/en/page.html?foo=bar'
const ROOT = 'http://localhost:4502/'
const OTHER = 'https://example.com/some/page'

test('the fold covers every registry group once, in registry order', () => {
  assert.deepEqual(
    AEM_LANE_GROUPS.flatMap((group) => group.from),
    AEM_GROUP_ORDER,
  )
})

test('an author content page packs the five registry groups into three board heads', () => {
  const lane = aemLane(PAGE)

  assert.ok(lane)
  assert.equal(lane.lane.id, 'aem')
  assert.deepEqual(
    lane.lane.items.map((item) => item.id),
    ['aem-page', 'aem-developer', 'aem-consoles'],
  )
  assert.deepEqual(
    lane.lane.items.map((item) => item.name),
    ['Page', 'Developer tools', 'Consoles'],
  )
  assert.equal(lane.context.resourcePath, '/content/mysite/us/en/page')

  // Universal Editor is Cloud-only, so the traditional page leaves it off; the
  // Consoles head sums management (4/4), consoles (5/8) and components (2/2).
  assert.deepEqual(lane.counts.get('aem-page'), { available: 6, total: 7 })
  assert.deepEqual(lane.counts.get('aem-developer'), { available: 15, total: 15 })
  assert.deepEqual(lane.counts.get('aem-consoles'), { available: 11, total: 14 })
})

test('the folded Consoles head keeps the registry order it merges', () => {
  const lane = aemLane(PAGE)
  const consoles = lane.lane.items.find((item) => item.id === 'aem-consoles')

  assert.deepEqual(
    consoles.tiles.slice(0, 4).map((tile) => tile.id),
    ['properties', 'versions', 'livecopy', 'publish'],
  )
  assert.deepEqual(
    consoles.tiles.slice(4, 12).map((tile) => tile.id),
    [
      'sites',
      'sitesRoot',
      'assets',
      'assetDetails',
      'damRoot',
      'assetJson',
      'experienceFragments',
      'projects',
    ],
  )
  assert.deepEqual(
    consoles.tiles.slice(12).map((tile) => tile.id),
    ['componentsConsole', 'templatesConsole'],
  )
  assert.equal(consoles.tiles.length, 14)
})

test('the tiles point back at their full rule through a ref', () => {
  const lane = aemLane(PAGE)
  const edit = lane.links.get('aem:edit')

  assert.equal(edit.label, 'Edit')
  assert.equal(edit.href, 'https://author.example.com/editor.html/content/mysite/us/en/page.html?foo=bar')

  const allTiles = lane.lane.items.flatMap((item) => item.tiles)
  assert.equal(allTiles.length, 36)
  for (const tile of allTiles) {
    assert.equal(tile.kind, 'aem')
    assert.equal(tile.size, 'xs')
    assert.ok(lane.links.has(tile.ref), tile.ref)
  }
})

test('an author root still qualifies, with the page-only links disabled', () => {
  const lane = aemLane(ROOT)

  assert.ok(lane)
  assert.deepEqual(lane.counts.get('aem-page'), { available: 3, total: 7 })
  assert.equal(lane.links.get('aem:edit').href, null)
  assert.ok(lane.links.get('aem:cacheBust').href)
})

test('a non-AEM tab keeps the groups, with only page-agnostic actions enabled', () => {
  const lane = aemLane(OTHER)

  assert.ok(lane)
  assert.equal(lane.lane.items.length, 3)
  assert.deepEqual(lane.counts.get('aem-page'), { available: 3, total: 7 })
  assert.deepEqual(lane.counts.get('aem-developer'), { available: 0, total: 15 })
  assert.deepEqual(lane.counts.get('aem-consoles'), { available: 0, total: 14 })
  assert.ok(lane.links.get('aem:disabled').href)
  assert.equal(lane.links.get('aem:edit').href, null)
  assert.equal(lane.links.get('aem:edit').disabledReason, 'Not an AEM page')
})

test('an unreadable tab URL leaves every destination dimmed', () => {
  for (const url of ['', 'not a url', 'chrome://extensions/']) {
    const lane = aemLane(url)
    assert.ok(lane, url)
    for (const counts of lane.counts.values()) {
      assert.equal(counts.available, 0, url)
    }
    assert.equal(lane.links.get('aem:disabled').href, null)
  }
})

test('an unresolved tab has no lane yet', () => {
  assert.equal(aemLane(null), null)
})

test('the clock is injectable so cache busting is testable', () => {
  const lane = aemLane(PAGE, { now: 1730000000000 })
  assert.match(lane.links.get('aem:cacheBust').href, /_random_=1730000000000/)
})
