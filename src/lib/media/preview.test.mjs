import assert from 'node:assert/strict'
import test from 'node:test'

import {
  assetsConsoleUrl,
  countSrcsetCandidates,
  describeMedia,
  formatBytes,
  formatDuration,
  formatFromUrl,
  formatSize,
  parseDamPath,
  positionCard,
  readBackgroundRecord,
  readMediaRecord,
} from './preview.js'

const AUTHOR = 'https://author-p123-e456.adobeaemcloud.com'
const DAM = `${AUTHOR}/content/dam/brand/hero.png`

test('parseDamPath finds the asset and rendition', () => {
  const parsed = parseDamPath(
    `${AUTHOR}/content/dam/brand/hero.png/_jcr_content/renditions/cq5dam.web.1280.1280.jpeg`,
  )
  assert.equal(parsed.damPath, '/content/dam/brand/hero.png')
  assert.equal(parsed.assetName, 'hero.png')
  assert.equal(parsed.rendition, 'cq5dam.web.1280.1280.jpeg')
  assert.equal(parsed.renditionLabel, 'web 1280×1280')
})

test('parseDamPath handles plain assets, originals and non-DAM URLs', () => {
  assert.deepEqual(parseDamPath(DAM), {
    damPath: '/content/dam/brand/hero.png',
    rendition: null,
    renditionLabel: null,
    assetName: 'hero.png',
  })

  const original = parseDamPath(
    `${AUTHOR}/content/dam/brand/hero.png/jcr:content/renditions/original`,
  )
  assert.equal(original.damPath, '/content/dam/brand/hero.png')
  assert.equal(original.renditionLabel, 'original')

  const external = parseDamPath('https://cdn.example.com/img/hero.png')
  assert.equal(external.damPath, null)
  assert.equal(external.assetName, null)
  assert.deepEqual(parseDamPath(''), external)
})

test('formatFromUrl normalizes the extension', () => {
  assert.equal(formatFromUrl('https://a/b/hero.PNG?x=1'), 'png')
  assert.equal(formatFromUrl('https://a/b/hero.jpeg'), 'jpeg')
  assert.equal(formatFromUrl('https://a/b/no-extension'), null)
  assert.equal(formatFromUrl(''), null)
})

test('countSrcsetCandidates counts comma separated entries', () => {
  assert.equal(countSrcsetCandidates('a.png 1x, b.png 2x'), 2)
  assert.equal(countSrcsetCandidates(' a.png 640w , '), 1)
  assert.equal(countSrcsetCandidates(''), 0)
})

test('describeMedia reports AEM paths, sizes and srcset flags', () => {
  const descriptor = describeMedia({
    kind: 'image',
    tag: 'IMG',
    base: `${AUTHOR}/content/site.html`,
    currentSrc: `${DAM}/_jcr_content/renditions/cq5dam.web.1280.1280.jpeg`,
    srcset: 'a.png 1x, b.png 2x',
    alt: 'Hero',
    loading: 'lazy',
    naturalWidth: 1280,
    naturalHeight: 720,
    renderedWidth: 640.4,
    renderedHeight: 360.2,
    complete: true,
    inPicture: true,
    pictureSources: [{ srcset: 'a.webp 1x', media: '(min-width: 800px)' }],
  })

  assert.equal(descriptor.format, 'jpeg')
  assert.equal(descriptor.damPath, '/content/dam/brand/hero.png')
  assert.equal(descriptor.renditionLabel, 'web 1280×1280')
  assert.deepEqual(descriptor.natural, { width: 1280, height: 720 })
  assert.deepEqual(descriptor.rendered, { width: 640, height: 360 })
  assert.equal(descriptor.flags.hasSources, true)
  assert.equal(descriptor.flags.broken, false)
  assert.equal(descriptor.sources.length, 1)
})

test('describeMedia flags broken, pending, tracker and placeholder images', () => {
  const broken = describeMedia({
    kind: 'image',
    base: 'https://example.com/page.html',
    currentSrc: 'https://example.com/missing.png',
    complete: true,
    naturalWidth: 0,
    naturalHeight: 0,
    renderedWidth: 300,
    renderedHeight: 200,
  })
  assert.equal(broken.flags.broken, true)

  const pending = describeMedia({
    kind: 'image',
    base: 'https://example.com/page.html',
    currentSrc: 'https://example.com/lazy.png',
    complete: false,
    naturalWidth: 0,
    naturalHeight: 0,
    renderedWidth: 300,
    renderedHeight: 200,
  })
  assert.equal(pending.flags.pending, true)
  assert.equal(pending.flags.broken, false)

  const tracker = describeMedia({
    kind: 'image',
    base: 'https://example.com/page.html',
    currentSrc: 'https://example.com/pixel.gif',
    complete: true,
    naturalWidth: 1,
    naturalHeight: 1,
    renderedWidth: 1,
    renderedHeight: 1,
  })
  assert.equal(tracker.flags.tracker, true)
  assert.equal(tracker.flags.tiny, true)

  const placeholder = describeMedia({
    kind: 'image',
    base: `${AUTHOR}/content/site.html`,
    currentSrc: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=',
    lazySrc: '/content/dam/brand/hero.png',
    complete: true,
    naturalWidth: 1,
    naturalHeight: 1,
    renderedWidth: 600,
    renderedHeight: 300,
  })
  assert.equal(placeholder.flags.placeholder, true)
  assert.equal(placeholder.url, DAM)
  assert.equal(placeholder.damPath, '/content/dam/brand/hero.png')
})

test('describeMedia describes videos with poster and duration', () => {
  const descriptor = describeMedia({
    kind: 'video',
    tag: 'VIDEO',
    base: 'https://example.com/page.html',
    src: 'https://example.com/clip.mp4',
    poster: 'https://example.com/clip.jpg',
    duration: 65.4,
    muted: true,
    loop: false,
    controls: true,
    naturalWidth: 1920,
    naturalHeight: 1080,
    renderedWidth: 800,
    renderedHeight: 450,
    sources: [{ src: 'https://example.com/clip.webm', type: 'video/webm' }],
  })

  assert.equal(descriptor.kind, 'video')
  assert.equal(descriptor.format, 'mp4')
  assert.equal(descriptor.poster, 'https://example.com/clip.jpg')
  assert.equal(descriptor.duration, 65.4)
  assert.equal(descriptor.sources.length, 1)
  assert.equal(descriptor.flags.hasSources, true)
})

test('describeMedia marks background images', () => {
  const descriptor = describeMedia({
    kind: 'background',
    base: 'https://example.com/page.html',
    url: 'https://example.com/bg.jpg',
    renderedWidth: 1440,
    renderedHeight: 600,
  })
  assert.equal(descriptor.flags.background, true)
  assert.equal(descriptor.kind, 'background')
  assert.equal(descriptor.format, 'jpg')
})

test('readMediaRecord maps image attributes and prefers currentSrc', () => {
  const attributes = {
    src: '/content/dam/brand/hero.png',
    srcset: '/a.png 1x, /b.png 2x',
    alt: 'Phone mockup',
    loading: 'lazy',
  }
  const img = {
    tagName: 'IMG',
    ownerDocument: { baseURI: `${AUTHOR}/content/site.html` },
    getAttribute: (name) => attributes[name] ?? null,
    closest: () => null,
    getBoundingClientRect: () => ({ width: 320, height: 180 }),
    complete: true,
    currentSrc: `${DAM}/_jcr_content/renditions/cq5dam.web.1280.1280.jpeg`,
    naturalWidth: 1280,
    naturalHeight: 720,
  }

  const record = readMediaRecord(img)
  assert.equal(record.kind, 'image')
  assert.equal(record.alt, 'Phone mockup')
  assert.equal(record.loading, 'lazy')
  assert.equal(record.inPicture, false)
  assert.equal(record.srcset, '/a.png 1x, /b.png 2x')
  assert.equal(record.renderedWidth, 320)
  assert.equal(record.complete, true)

  const descriptor = describeMedia(record)
  assert.equal(descriptor.renditionLabel, 'web 1280×1280')
  assert.equal(descriptor.flags.hasSources, true)
})

test('readMediaRecord reads picture sources and video metadata', () => {
  const source = {
    getAttribute: (name) =>
      ({
        srcset: '/hero.webp 1x',
        media: '(min-width: 800px)',
        type: 'image/webp',
      })[name] ?? null,
  }
  const picture = {
    querySelectorAll: () => [source],
  }
  const img = {
    tagName: 'IMG',
    ownerDocument: { baseURI: 'https://example.com/page.html' },
    getAttribute: (name) => ({ src: '/hero.png' })[name] ?? null,
    closest: () => picture,
    getBoundingClientRect: () => ({ width: 100, height: 100 }),
    complete: true,
    currentSrc: 'https://example.com/hero.webp',
    naturalWidth: 800,
    naturalHeight: 800,
  }
  const imageRecord = readMediaRecord(img)
  assert.equal(imageRecord.inPicture, true)
  assert.deepEqual(imageRecord.pictureSources, [
    {
      src: '',
      srcset: '/hero.webp 1x',
      media: '(min-width: 800px)',
      sizes: '',
      type: 'image/webp',
      matchesMedia: null,
    },
  ])

  const video = {
    tagName: 'VIDEO',
    ownerDocument: { baseURI: 'https://example.com/page.html' },
    getAttribute: (name) => ({ src: '/clip.mp4', poster: '/clip.jpg' })[name] ?? null,
    getBoundingClientRect: () => ({ width: 640, height: 360 }),
    currentSrc: 'https://example.com/clip.mp4',
    videoWidth: 1920,
    videoHeight: 1080,
    duration: 12,
    muted: true,
    loop: true,
    controls: false,
    autoplay: false,
    querySelectorAll: () => [],
  }
  const videoRecord = readMediaRecord(video)
  assert.equal(videoRecord.kind, 'video')
  assert.equal(videoRecord.poster, 'https://example.com/clip.jpg')
  assert.equal(videoRecord.duration, 12)

  const descriptor = describeMedia(videoRecord)
  assert.equal(descriptor.poster, 'https://example.com/clip.jpg')
  assert.equal(descriptor.loop, true)
})

test('readBackgroundRecord extracts the first background url', () => {
  const el = {
    tagName: 'DIV',
    id: 'hero',
    className: 'hero hero--tall',
    ownerDocument: {
      baseURI: 'https://example.com/page.html',
      defaultView: {
        getComputedStyle: () => ({
          backgroundImage: 'url("/content/dam/brand/bg.jpg")',
        }),
      },
    },
    getBoundingClientRect: () => ({ width: 1200, height: 500 }),
  }

  const record = readBackgroundRecord(el)
  assert.equal(record.kind, 'background')
  assert.equal(record.url, 'https://example.com/content/dam/brand/bg.jpg')
  assert.equal(record.label, 'div#hero.hero')
  assert.equal(describeMedia(record).damPath, '/content/dam/brand/bg.jpg')
  assert.equal(readBackgroundRecord({ ...el, ownerDocument: { baseURI: '', defaultView: { getComputedStyle: () => ({ backgroundImage: 'none' }) } } }), null)
})

test('formatting helpers', () => {
  assert.equal(formatBytes(1536), '1.5 KB')
  assert.equal(formatBytes(243_000), '237 KB')
  assert.equal(formatBytes(0), null)
  assert.equal(formatDuration(65), '1:05')
  assert.equal(formatDuration(null), null)
  assert.equal(formatSize({ width: 0, height: 0 }), '—')
  assert.equal(formatSize({ width: 1280, height: 720 }), '1280 × 720')
})

test('positionCard prefers the right, falls back to the left and clamps', () => {
  const viewport = { width: 1440, height: 900 }

  const right = positionCard({
    anchor: { left: 100, top: 100, width: 200, height: 100 },
    card: { width: 360, height: 300 },
    viewport,
  })
  assert.equal(right.side, 'right')
  assert.equal(right.left, 316)
  assert.equal(right.top, 12)

  const left = positionCard({
    anchor: { left: 1100, top: 300, width: 300, height: 100 },
    card: { width: 360, height: 300 },
    viewport,
  })
  assert.equal(left.side, 'left')
  assert.equal(left.left, 724)
  assert.equal(left.top, 200)

  // Neither side fits: stay on the right and clamp inside the viewport, both
  // horizontally and vertically.
  const pinned = positionCard({
    anchor: { left: 700, top: 850, width: 300, height: 100 },
    card: { width: 1000, height: 300 },
    viewport,
  })
  assert.equal(pinned.side, 'right')
  assert.equal(pinned.left, 428)
  assert.equal(pinned.top, 588)
})

test('assetsConsoleUrl only links author hosts', () => {
  assert.equal(
    assetsConsoleUrl(DAM, '/content/dam/brand/hero.png'),
    `${AUTHOR}/assets.html/content/dam/brand/hero.png`,
  )
  assert.equal(
    assetsConsoleUrl(
      'https://local.example.com:4502/content/dam/brand/hero.png',
      '/content/dam/brand/hero.png',
    ),
    'https://local.example.com:4502/assets.html/content/dam/brand/hero.png',
  )
  assert.equal(
    assetsConsoleUrl(
      'https://www.norton.com/content/dam/brand/hero.png',
      '/content/dam/brand/hero.png',
    ),
    null,
  )
  assert.equal(assetsConsoleUrl('', '/content/dam/brand/hero.png'), null)
  assert.equal(assetsConsoleUrl(DAM, null), null)
})

test('formatFromUrl understands data URIs', () => {
  assert.equal(formatFromUrl('data:image/svg+xml;charset=utf-8,%3Csvg%3E'), 'svg')
  assert.equal(formatFromUrl('data:image/png;base64,AAAA'), 'png')
  assert.equal(formatFromUrl('data:application/pdf;base64,AAAA'), 'pdf')
})

test('describeMedia marks inline SVG and builds a data-URI preview', () => {
  const descriptor = describeMedia({
    kind: 'svg',
    tag: 'SVG',
    base: 'https://example.com/page.html',
    label: 'svg#logo',
    title: 'Acme logo',
    alt: 'Acme logo',
    markup: '<svg xmlns="http://www.w3.org/2000/svg"><rect/></svg>',
    viewBox: { x: 0, y: 0, width: 240, height: 80 },
    useRefs: ['#acme-mark'],
    naturalWidth: 240,
    naturalHeight: 80,
    renderedWidth: 120,
    renderedHeight: 40,
  })

  assert.equal(descriptor.kind, 'svg')
  assert.equal(descriptor.format, 'svg')
  assert.equal(descriptor.flags.inline, true)
  assert.equal(descriptor.url, '')
  assert.equal(descriptor.fileName, null)
  assert.equal(descriptor.damPath, null)
  assert.deepEqual(descriptor.viewBox, { x: 0, y: 0, width: 240, height: 80 })
  assert.deepEqual(descriptor.useRefs, ['#acme-mark'])
  assert.ok(descriptor.previewUrl.startsWith('data:image/svg+xml'))
  assert.equal(descriptor.natural.width, 240)
})

test('readInlineSvgRecord reads viewBox, title and use references', () => {
  globalThis.XMLSerializer = class {
    serializeToString() {
      return '<svg xmlns="http://www.w3.org/2000/svg"><use href="#mark"/></svg>'
    }
  }

  const svg = {
    tagName: 'svg',
    id: 'logo',
    className: { baseVal: 'brand' },
    ownerDocument: { baseURI: 'https://example.com/page.html' },
    getAttribute: (name) => ({ class: 'brand logo' })[name] ?? null,
    querySelector: (selector) =>
      selector === 'title' ? { textContent: 'Acme logo' } : null,
    querySelectorAll: (selector) =>
      selector === 'use' ? [{ getAttribute: () => '#mark' }] : [],
    getBoundingClientRect: () => ({ width: 120, height: 40 }),
    viewBox: { baseVal: { x: 0, y: 0, width: 240, height: 80 } },
    cloneNode: () => ({
      getAttribute: (name) => ({ width: '120', height: '40' })[name] ?? null,
      setAttribute() {},
      removeAttribute() {},
    }),
  }

  const record = readMediaRecord(svg)
  assert.equal(record.kind, 'svg')
  assert.equal(record.label, 'svg#logo.brand')
  assert.equal(record.alt, 'Acme logo')
  assert.deepEqual(record.useRefs, ['#mark'])
  assert.ok(record.markup.includes('<svg'))

  const descriptor = describeMedia(record)
  assert.equal(descriptor.format, 'svg')
  assert.ok(descriptor.previewUrl.startsWith('data:image/svg+xml'))

  delete globalThis.XMLSerializer
})

test('readAudioRecord and readObjectRecord describe their sources', () => {
  const audio = {
    tagName: 'AUDIO',
    ownerDocument: { baseURI: 'https://example.com/page.html' },
    getAttribute: (name) => ({ src: '/media/theme.mp3' })[name] ?? null,
    getBoundingClientRect: () => ({ width: 300, height: 32 }),
    currentSrc: 'https://example.com/media/theme.mp3',
    duration: 95,
    muted: false,
    loop: true,
    controls: true,
    autoplay: false,
    querySelectorAll: () => [],
  }
  const audioDescriptor = describeMedia(readMediaRecord(audio))
  assert.equal(audioDescriptor.kind, 'audio')
  assert.equal(audioDescriptor.format, 'mp3')
  assert.equal(audioDescriptor.duration, 95)
  assert.equal(audioDescriptor.loop, true)

  const svgObject = {
    tagName: 'OBJECT',
    ownerDocument: { baseURI: 'https://example.com/page.html' },
    getAttribute: (name) =>
      ({ data: '/content/dam/brand/logo.svg', type: 'image/svg+xml' })[name] ??
      null,
    getBoundingClientRect: () => ({ width: 200, height: 80 }),
  }
  const objectDescriptor = describeMedia(readMediaRecord(svgObject))
  assert.equal(objectDescriptor.kind, 'image')
  assert.equal(objectDescriptor.format, 'svg')
  assert.equal(
    objectDescriptor.url,
    'https://example.com/content/dam/brand/logo.svg',
  )
  assert.equal(objectDescriptor.damPath, '/content/dam/brand/logo.svg')

  const pdf = {
    ...svgObject,
    getAttribute: (name) =>
      ({ data: '/docs/brief.pdf', type: 'application/pdf' })[name] ?? null,
  }
  assert.equal(readMediaRecord(pdf), null)
})

test('picture sources win over an empty sources array', () => {
  const descriptor = describeMedia({
    kind: 'image',
    tag: 'IMG',
    base: 'https://www.example.com/',
    currentSrc: 'https://www.example.com/hero.webp',
    inPicture: true,
    sources: [],
    pictureSources: [
      {
        src: '',
        srcset: '/hero-2560.webp 2560w',
        media: '(min-width: 1441px)',
        sizes: '100vw',
        type: 'image/webp',
      },
    ],
    complete: true,
    naturalWidth: 2560,
    naturalHeight: 784,
    renderedWidth: 2183,
    renderedHeight: 784,
  })

  assert.equal(descriptor.sources.length, 1)
  assert.equal(descriptor.sources[0].media, '(min-width: 1441px)')
  assert.equal(descriptor.flags.hasSources, true)
})

test('describeMedia marks the winning picture source', () => {
  const pictureSources = [
    {
      src: '',
      srcset: '/hero-1280.webp 1280w',
      media: '(min-width: 800px)',
      sizes: '',
      type: 'image/webp',
      matchesMedia: true,
    },
    {
      src: '',
      srcset: '/hero-640.webp 640w',
      media: '',
      sizes: '',
      type: 'image/webp',
      matchesMedia: null,
    },
  ]
  const descriptor = describeMedia({
    kind: 'image',
    tag: 'IMG',
    base: 'https://example.com/page.html',
    src: '/hero.png',
    currentSrc: 'https://example.com/hero-640.webp',
    inPicture: true,
    pictureSources,
    complete: true,
    naturalWidth: 640,
    naturalHeight: 360,
    renderedWidth: 640,
    renderedHeight: 360,
  })

  assert.equal(descriptor.sources[0].selected, false)
  assert.equal(descriptor.sources[1].selected, true)
  assert.equal(descriptor.sources[1].candidates[0].selected, true)
  assert.equal(descriptor.sources[0].candidates[0].selected, false)
  assert.equal(descriptor.flags.fallback, false)
  assert.equal(descriptor.resolvedFrom, 'currentSrc')
})

test('describeMedia falls back to a declared picture source when nothing loaded', () => {
  const descriptor = describeMedia({
    kind: 'image',
    tag: 'IMG',
    base: 'https://example.com/page.html',
    src: '',
    currentSrc: '',
    inPicture: true,
    pictureSources: [
      {
        src: '/hero-wide.webp',
        srcset: '',
        media: '(min-width: 1441px)',
        sizes: '',
        type: 'image/webp',
        matchesMedia: false,
      },
      {
        src: '',
        srcset: '/hero-1280.webp 1280w',
        media: '(min-width: 800px)',
        sizes: '',
        type: 'image/webp',
        matchesMedia: true,
      },
    ],
    complete: false,
    naturalWidth: 0,
    naturalHeight: 0,
    renderedWidth: 640,
    renderedHeight: 360,
  })

  // The matching source wins; the one a media query rules out is skipped.
  assert.equal(descriptor.url, 'https://example.com/hero-1280.webp')
  assert.equal(descriptor.resolvedFrom, 'source')
  assert.equal(descriptor.flags.fallback, true)
  assert.equal(descriptor.flags.pending, true)
  assert.equal(descriptor.flags.broken, false)
})

test('describeMedia falls back to a video source and to its own srcset', () => {
  const video = describeMedia({
    kind: 'video',
    tag: 'VIDEO',
    base: 'https://example.com/page.html',
    src: '',
    currentSrc: '',
    sources: [
      {
        src: '/clip.webm',
        srcset: '',
        media: '',
        sizes: '',
        type: 'video/webm',
        matchesMedia: null,
      },
    ],
    renderedWidth: 640,
    renderedHeight: 360,
  })
  assert.equal(video.url, 'https://example.com/clip.webm')
  assert.equal(video.resolvedFrom, 'source')
  assert.equal(video.flags.fallback, true)

  const image = describeMedia({
    kind: 'image',
    tag: 'IMG',
    base: 'https://example.com/page.html',
    src: '',
    currentSrc: '',
    srcset: '/a.png 1x, /b.png 2x',
    complete: false,
    naturalWidth: 0,
    naturalHeight: 0,
    renderedWidth: 300,
    renderedHeight: 200,
  })
  assert.equal(image.url, 'https://example.com/a.png')
  assert.equal(image.resolvedFrom, 'srcset')
  assert.equal(image.flags.fallback, true)
  assert.equal(image.srcsetCandidates.length, 2)
  assert.equal(image.srcsetCandidates[0].descriptor, '1x')
})

test('readSources evaluates media queries against the page viewport', () => {
  const source = {
    getAttribute: (name) =>
      ({
        srcset: '/hero.webp 1x',
        media: '(min-width: 800px)',
      })[name] ?? null,
  }
  const picture = {
    querySelectorAll: () => [source],
    ownerDocument: {
      baseURI: 'https://example.com/page.html',
      defaultView: {
        matchMedia: (query) => ({ matches: query === '(min-width: 800px)' }),
      },
    },
  }
  const img = {
    tagName: 'IMG',
    ownerDocument: picture.ownerDocument,
    getAttribute: (name) => ({ src: '/hero.png' })[name] ?? null,
    closest: () => picture,
    getBoundingClientRect: () => ({ width: 100, height: 100 }),
    complete: true,
    currentSrc: 'https://example.com/hero.webp',
    naturalWidth: 800,
    naturalHeight: 800,
  }

  assert.equal(readMediaRecord(img).pictureSources[0].matchesMedia, true)
})
