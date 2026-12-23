import assert from 'node:assert/strict'
import test from 'node:test'
import {
  buildUserAgent,
  estimateWindowChrome,
  fitScale,
  minimumWindowWidth,
  orientedSize,
  planWindow,
  resolveMode,
} from './plan.js'

const phone = { id: 'p', label: 'Phone', width: 390, height: 844, dpr: 3, mobile: true }
const laptop = { id: 'l', label: 'Laptop', width: 1470, height: 956, dpr: 2, mobile: false }
const huge = { id: 'h', label: 'Huge', width: 5120, height: 2880, dpr: 2, mobile: false }

test('window chrome and minimum widths differ per platform', () => {
  assert.deepEqual(estimateWindowChrome('mac').width, 2)
  assert.deepEqual(estimateWindowChrome('Windows').width, 16)
  assert.equal(minimumWindowWidth('mac'), 400)
  assert.equal(minimumWindowWidth('windows'), 500)
})

test('planWindow adds chrome and flags fitting presets', () => {
  const plan = planWindow({
    preset: laptop,
    platform: 'mac',
    availWidth: 2560,
    availHeight: 1440,
  })
  assert.equal(plan.width, 1472)
  assert.equal(plan.height, 1052)
  assert.equal(plan.fits, true)
  assert.equal(plan.tooNarrow, false)
})

test('planWindow clamps to available space and minimum width', () => {
  const roomy = planWindow({
    preset: huge,
    platform: 'windows',
    availWidth: 1920,
    availHeight: 1080,
  })
  assert.equal(roomy.width, 1904)
  assert.equal(roomy.height, 1064)
  assert.equal(roomy.widthClamped, true)
  assert.equal(roomy.heightClamped, true)

  const narrow = planWindow({
    preset: phone,
    platform: 'mac',
    availWidth: 2560,
    availHeight: 1440,
  })
  assert.equal(narrow.width, 400)
  assert.equal(narrow.tooNarrow, true)
  assert.equal(narrow.fits, false)
})

test('resolveMode picks emulation for mobile and oversized presets', () => {
  assert.equal(
    resolveMode({ mode: 'window', preset: phone, platform: 'mac' }),
    'window',
  )
  assert.equal(
    resolveMode({ mode: 'emulate', preset: laptop, platform: 'mac' }),
    'emulate',
  )
  assert.equal(
    resolveMode({
      mode: 'auto',
      preset: phone,
      platform: 'mac',
      availWidth: 2560,
      availHeight: 1440,
    }),
    'emulate',
  )
  assert.equal(
    resolveMode({
      mode: 'auto',
      preset: laptop,
      platform: 'mac',
      availWidth: 2560,
      availHeight: 1440,
    }),
    'window',
  )
  assert.equal(
    resolveMode({
      mode: 'auto',
      preset: huge,
      platform: 'mac',
      availWidth: 2560,
      availHeight: 1440,
    }),
    'emulate',
  )
})

test('orientedSize swaps width and height in landscape', () => {
  assert.deepEqual(orientedSize(phone, 'portrait'), {
    width: 390,
    height: 844,
    orientation: 'portrait',
  })
  assert.deepEqual(orientedSize(phone, 'landscape'), {
    width: 844,
    height: 390,
    orientation: 'landscape',
  })
  const auto = orientedSize({ width: 1024, height: null }, 'portrait', 700)
  assert.equal(auto.height, 700)
})

test('fitScale never exceeds 1 and never drops below 0.1', () => {
  assert.equal(fitScale(390, 844, 300, 500), 0.592)
  assert.equal(fitScale(4000, 4000, 300, 500), 0.1)
  assert.equal(fitScale(100, 100, 1000, 1000), 1)
  assert.equal(fitScale(0, 100, 1000, 1000), 1)
})

test('buildUserAgent returns plausible agents and null otherwise', () => {
  const ios = buildUserAgent('ios', { chromeVersion: '141.0.7390.0' })
  assert.match(ios.userAgent, /iPhone/)
  assert.equal(ios.metadata.mobile, true)

  const android = buildUserAgent('android', { chromeVersion: '141' })
  assert.match(android.userAgent, /Chrome\/141\.0\.0\.0 Mobile/)

  const windows = buildUserAgent('windows', { chromeVersion: '141' })
  assert.match(windows.userAgent, /Windows NT 10\.0/)
  assert.match(windows.userAgent, /Chrome\/141\.0\.0\.0 Safari/)

  assert.equal(buildUserAgent('none', { mobile: false }), null)
  assert.equal(buildUserAgent('none', { mobile: true }), null)
})

test('a measured chrome strip replaces the platform estimate', () => {
  const measured = planWindow({
    preset: laptop,
    platform: 'mac',
    frame: { width: 0, height: 74 },
    availWidth: 2560,
    availHeight: 1440,
  })
  assert.equal(measured.width, 1470)
  assert.equal(measured.height, 956 + 74)

  // Chrome's constants still win when no strip was measured.
  const estimated = planWindow({
    preset: laptop,
    platform: 'mac',
    availWidth: 2560,
    availHeight: 1440,
  })
  assert.equal(estimated.height, 956 + 96)
})

test('without the debugging protocol every mode becomes a window resize', () => {
  const args = { preset: phone, platform: 'mac', availWidth: 1440, availHeight: 900 }
  assert.equal(resolveMode({ ...args, mode: 'emulate', emulate: false }), 'window')
  assert.equal(resolveMode({ ...args, mode: 'auto', emulate: false }), 'window')
  assert.equal(resolveMode({ ...args, mode: 'window', emulate: false }), 'window')
  // Chromium keeps its Auto split.
  assert.equal(resolveMode({ ...args, mode: 'emulate' }), 'emulate')
  assert.equal(resolveMode({ ...args, mode: 'auto' }), 'emulate')
})
