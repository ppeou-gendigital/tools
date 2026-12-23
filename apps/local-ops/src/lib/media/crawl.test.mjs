import assert from 'node:assert/strict'
import test from 'node:test'

import { crawlDocument } from './crawl.js'

const MEDIA_SELECTOR = 'img, video, audio, object, embed, svg'

function makeImage({ id, currentSrc, natural = [800, 600], rendered = [400, 300] }) {
  return {
    tagName: 'IMG',
    id,
    className: '',
    ownerDocument: { baseURI: 'https://author-p1-e1.adobeaemcloud.com/content/site.html' },
    getAttribute: (name) => (name === 'src' ? currentSrc : null),
    closest: () => null,
    getBoundingClientRect: () => ({ width: rendered[0], height: rendered[1] }),
    complete: true,
    currentSrc,
    naturalWidth: natural[0],
    naturalHeight: natural[1],
  }
}

function makeVideo({ id, currentSrc, poster }) {
  return {
    tagName: 'VIDEO',
    id,
    className: '',
    ownerDocument: { baseURI: 'https://author-p1-e1.adobeaemcloud.com/content/site.html' },
    getAttribute: (name) =>
      ({ src: currentSrc, poster })[name] ?? null,
    getBoundingClientRect: () => ({ width: 640, height: 360 }),
    currentSrc,
    videoWidth: 1280,
    videoHeight: 720,
    duration: 30,
    muted: true,
    querySelectorAll: () => [],
  }
}

function makeBackground(id, backgroundImage) {
  return {
    tagName: 'DIV',
    id,
    className: 'hero',
    ownerDocument: {
      baseURI: 'https://author-p1-e1.adobeaemcloud.com/content/site.html',
      defaultView: { getComputedStyle: () => ({ backgroundImage }) },
    },
    getBoundingClientRect: () => ({ width: 1200, height: 500 }),
  }
}

const hero = makeImage({
  id: 'hero',
  currentSrc:
    'https://author-p1-e1.adobeaemcloud.com/content/dam/brand/hero.png/_jcr_content/renditions/cq5dam.web.1280.1280.jpeg',
})

test('crawlDocument collects images, videos and backgrounds', () => {
  const video = makeVideo({
    id: 'clip',
    currentSrc: 'https://cdn.example.com/clip.mp4',
    poster: 'https://cdn.example.com/clip.jpg',
  })
  const background = makeBackground('bg', 'url("/content/dam/brand/bg.jpg")')

  const doc = {
    querySelectorAll: (selector) =>
      selector === MEDIA_SELECTOR ? [hero, video] : [hero, video, background],
  }

  const { items, elements } = crawlDocument(doc)

  assert.equal(items.length, 3)
  assert.equal(elements.length, 3)
  assert.deepEqual(
    items.map((item) => item.kind),
    ['image', 'video', 'background'],
  )
  assert.equal(items[0].damPath, '/content/dam/brand/hero.png')
  assert.equal(items[1].poster, 'https://cdn.example.com/clip.jpg')
  assert.equal(items[2].damPath, '/content/dam/brand/bg.jpg')
  assert.deepEqual(
    items.map((item) => item.elementIndex),
    [0, 1, 2],
  )
  assert.equal(elements[0], hero)
  assert.equal(items[0].count, 1)
})

test('crawlDocument collapses duplicates but keeps one element reference', () => {
  const duplicate = makeImage({
    id: 'hero-2',
    currentSrc: hero.currentSrc,
  })
  const doc = {
    querySelectorAll: (selector) => (selector === MEDIA_SELECTOR ? [hero, duplicate] : []),
  }

  const { items, elements } = crawlDocument(doc, { includeBackgrounds: false })
  assert.equal(items.length, 1)
  assert.equal(items[0].count, 2)
  assert.equal(elements.length, 1)
  assert.equal(elements[0], hero)
})

test('crawlDocument can skip background scanning', () => {
  const background = makeBackground('bg', 'url("/content/dam/brand/bg.jpg")')
  const doc = {
    querySelectorAll: (selector) =>
      selector === MEDIA_SELECTOR ? [hero] : [background, hero],
  }
  const { items } = crawlDocument(doc, { includeBackgrounds: false })
  assert.equal(items.length, 1)
  assert.equal(items[0].kind, 'image')
})

test('crawlDocument ignores background icons below the minimum size', () => {
  const icon = makeBackground('icon', 'url("/content/dam/brand/icon.png")')
  icon.getBoundingClientRect = () => ({ width: 16, height: 16 })
  const doc = {
    querySelectorAll: (selector) => (selector === MEDIA_SELECTOR ? [] : [icon]),
  }
  const { items } = crawlDocument(doc)
  assert.equal(items.length, 0)
})

test('crawlDocument drops records without a URL', () => {
  const empty = makeImage({ id: 'empty', currentSrc: '' })
  const doc = {
    querySelectorAll: (selector) => (selector === MEDIA_SELECTOR ? [empty] : []),
  }
  const { items, elements } = crawlDocument(doc, { includeBackgrounds: false })
  assert.equal(items.length, 0)
  assert.equal(elements.length, 0)
})

test('crawlDocument keeps media that only declares <source> candidates', () => {
  const sourceEl = {
    getAttribute: (name) =>
      ({ src: '/media/clip.webm', type: 'video/webm' })[name] ?? null,
  }
  const video = {
    tagName: 'VIDEO',
    id: 'clip',
    className: '',
    ownerDocument: { baseURI: 'https://example.com/page.html' },
    getAttribute: () => null,
    getBoundingClientRect: () => ({ width: 640, height: 360 }),
    currentSrc: '',
    videoWidth: 0,
    videoHeight: 0,
    duration: Number.NaN,
    muted: false,
    loop: false,
    controls: false,
    autoplay: false,
    querySelectorAll: (selector) => (selector === 'source' ? [sourceEl] : []),
  }
  const doc = {
    querySelectorAll: (selector) => (selector === MEDIA_SELECTOR ? [video] : []),
  }

  const { items } = crawlDocument(doc, { includeBackgrounds: false })
  assert.equal(items.length, 1)
  assert.equal(items[0].url, 'https://example.com/media/clip.webm')
  assert.equal(items[0].flags.fallback, true)
  assert.equal(items[0].sources[0].selected, false)
})

test('crawlDocument includes audio, object and inline SVG', () => {
  const audio = {
    tagName: 'AUDIO',
    ownerDocument: { baseURI: 'https://example.com/page.html' },
    getAttribute: (name) => ({ src: '/media/theme.mp3' })[name] ?? null,
    getBoundingClientRect: () => ({ width: 320, height: 32 }),
    currentSrc: 'https://example.com/media/theme.mp3',
    duration: 30,
    muted: false,
    loop: false,
    controls: true,
    autoplay: false,
    querySelectorAll: () => [],
  }

  const object = {
    tagName: 'OBJECT',
    ownerDocument: { baseURI: 'https://example.com/page.html' },
    getAttribute: (name) =>
      ({ data: '/content/dam/brand/logo.svg', type: 'image/svg+xml' })[name] ??
      null,
    getBoundingClientRect: () => ({ width: 200, height: 80 }),
  }

  const svg = {
    tagName: 'svg',
    id: 'logo',
    className: { baseVal: '' },
    ownerDocument: { baseURI: 'https://example.com/page.html' },
    getAttribute: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
    getBoundingClientRect: () => ({ width: 240, height: 80 }),
    viewBox: { baseVal: { x: 0, y: 0, width: 240, height: 80 } },
    parentElement: null,
  }

  const nestedSvg = {
    ...svg,
    id: 'nested',
    parentElement: { closest: () => svg },
  }

  const doc = {
    querySelectorAll: (selector) =>
      selector === 'img, video, audio, object, embed, svg'
        ? [hero, audio, object, svg, nestedSvg]
        : [],
  }

  const { items } = crawlDocument(doc, { includeBackgrounds: false })
  assert.deepEqual(
    items.map((item) => item.kind),
    ['image', 'audio', 'image', 'svg'],
  )
  assert.equal(items[1].format, 'mp3')
  assert.equal(items[2].format, 'svg')
  assert.equal(items[3].flags.inline, true)
  assert.equal(items[3].viewBox.width, 240)
})

test('crawlDocument skips icon-sized inline SVG', () => {
  const icon = {
    tagName: 'svg',
    id: 'icon',
    ownerDocument: { baseURI: 'https://example.com/page.html' },
    getAttribute: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
    getBoundingClientRect: () => ({ width: 24, height: 24 }),
    viewBox: { baseVal: { x: 0, y: 0, width: 24, height: 24 } },
    parentElement: null,
  }
  const doc = {
    querySelectorAll: (selector) => (selector === MEDIA_SELECTOR ? [icon] : []),
  }
  const { items } = crawlDocument(doc, { includeBackgrounds: false })
  assert.equal(items.length, 0)
})
