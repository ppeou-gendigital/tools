const WINDOW_CHROME = {
  mac: { width: 2, height: 96 },
  windows: { width: 16, height: 122 },
  linux: { width: 2, height: 112 },
  other: { width: 2, height: 104 },
}

function platformKey(platform) {
  const value = String(platform ?? '').toLowerCase()
  if (value.includes('win')) return 'windows'
  if (value.includes('mac')) return 'mac'
  if (value.includes('linux')) return 'linux'
  if (value.includes('cros')) return 'linux'
  return 'other'
}

export function estimateWindowChrome(platform) {
  return { ...WINDOW_CHROME[platformKey(platform)] }
}

export function minimumWindowWidth(platform) {
  return platformKey(platform) === 'windows' ? 500 : 400
}

/**
 * A window includes browser chrome, so its outer size is larger than the
 * requested viewport. Window mode is deliberately approximate; Emulate is
 * the exact path. `frame` carries a measured chrome strip on browsers where
 * the platform estimate would be wrong (Firefox, Safari).
 */
export function planWindow({
  preset,
  platform,
  availWidth,
  availHeight,
  currentWidth,
  currentHeight,
  frame = null,
}) {
  const chrome = frame ? { ...frame } : estimateWindowChrome(platform)
  const minWidth = minimumWindowWidth(platform)
  const desiredWidth = Math.round(preset.width + chrome.width)
  const desiredHeight =
    preset.height == null
      ? currentHeight
      : Math.round(preset.height + chrome.height)
  const tooNarrow = desiredWidth < minWidth

  let width = Math.max(desiredWidth, minWidth)
  let height = desiredHeight
  let widthClamped = tooNarrow
  let heightClamped = false

  if (availWidth && width > availWidth - 16) {
    width = Math.max(minWidth, Math.round(availWidth - 16))
    widthClamped = true
  }
  if (availHeight && height && height > availHeight - 16) {
    height = Math.round(availHeight - 16)
    heightClamped = true
  }

  return {
    width,
    height,
    minWidth,
    tooNarrow,
    fits:
      !tooNarrow &&
      (!availHeight || !desiredHeight || desiredHeight <= availHeight),
    widthClamped,
    heightClamped,
  }
}

export function resolveMode({
  mode,
  preset,
  platform,
  availWidth,
  availHeight,
  emulate = true,
}) {
  // Without the debugging protocol (Firefox, Safari) a real window is the only
  // way to reach the requested size, exact or not.
  if (!emulate) return 'window'
  if (mode === 'emulate') return 'emulate'
  if (mode === 'window') return 'window'

  // Auto: phones and tablets use exact emulation; larger presets use a real
  // window when the window can actually fit on the display.
  if (preset.mobile) return 'emulate'
  const plan = planWindow({
    preset,
    platform,
    availWidth,
    availHeight,
  })
  return plan.fits ? 'window' : 'emulate'
}

export function orientedSize(preset, orientation, fallbackHeight) {
  const portraitHeight =
    preset.height == null ? fallbackHeight ?? null : preset.height
  const landscape = orientation === 'landscape'
  return {
    width: landscape ? portraitHeight ?? preset.width : preset.width,
    height: landscape ? preset.width : portraitHeight,
    orientation,
  }
}

export function fitScale(width, height, viewportWidth, viewportHeight) {
  if (
    !width ||
    !height ||
    !viewportWidth ||
    !viewportHeight ||
    width <= 0 ||
    height <= 0
  ) {
    return 1
  }
  const scale = Math.min(1, viewportWidth / width, viewportHeight / height)
  return Math.max(0.1, Math.round(scale * 1000) / 1000)
}

function chromeMajor(chromeVersion) {
  const match = /^(\d+)/.exec(String(chromeVersion ?? ''))
  return match ? match[1] : '140'
}

/**
 * Builds a believable user agent for the preset family. Apple devices get
 * Safari, Android gets Chrome, Windows and macOS get Chrome.
 */
export function buildUserAgent(platform, { chromeVersion = '140', mobile } = {}) {
  const major = chromeMajor(chromeVersion)
  const isMobile = Boolean(mobile)

  if (platform === 'ios') {
    return {
      userAgent:
        `Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) ` +
        `AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 ` +
        `Mobile/15E148 Safari/604.1`,
      platform: 'iPhone',
      metadata: {
        brands: [],
        fullVersionList: [],
        platform: 'iOS',
        platformVersion: '26.0.0',
        architecture: '',
        model: '',
        mobile: true,
        bitness: '',
        wow64: false,
      },
    }
  }

  if (platform === 'ipados') {
    return {
      userAgent:
        `Mozilla/5.0 (iPad; CPU OS 26_0 like Mac OS X) ` +
        `AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 ` +
        `Mobile/15E148 Safari/604.1`,
      platform: 'iPad',
      metadata: {
        brands: [],
        fullVersionList: [],
        platform: 'iPadOS',
        platformVersion: '26.0.0',
        architecture: '',
        model: '',
        mobile: true,
        bitness: '',
        wow64: false,
      },
    }
  }

  if (platform === 'android') {
    return {
      userAgent:
        `Mozilla/5.0 (Linux; Android 16; Mobile) ` +
        `AppleWebKit/537.36 (KHTML, like Gecko) ` +
        `Chrome/${major}.0.0.0 Mobile Safari/537.36`,
      platform: 'Linux armv8l',
      metadata: {
        brands: [
          { brand: 'Chromium', version: major },
          { brand: 'Google Chrome', version: major },
        ],
        fullVersionList: [
          { brand: 'Chromium', version: `${major}.0.0.0` },
          { brand: 'Google Chrome', version: `${major}.0.0.0` },
        ],
        platform: 'Android',
        platformVersion: '16.0.0',
        architecture: '',
        model: '',
        mobile: true,
        bitness: '',
        wow64: false,
      },
    }
  }

  if (platform === 'windows') {
    return {
      userAgent:
        `Mozilla/5.0 (Windows NT 10.0; Win64; x64) ` +
        `AppleWebKit/537.36 (KHTML, like Gecko) ` +
        `Chrome/${major}.0.0.0 Safari/537.36`,
      platform: 'Win32',
      metadata: {
        brands: [
          { brand: 'Chromium', version: major },
          { brand: 'Google Chrome', version: major },
        ],
        fullVersionList: [
          { brand: 'Chromium', version: `${major}.0.0.0` },
          { brand: 'Google Chrome', version: `${major}.0.0.0` },
        ],
        platform: 'Windows',
        platformVersion: '15.0.0',
        architecture: 'x86',
        model: '',
        mobile: false,
        bitness: '64',
        wow64: false,
      },
    }
  }

  if (platform === 'mac') {
    return {
      userAgent:
        `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) ` +
        `AppleWebKit/537.36 (KHTML, like Gecko) ` +
        `Chrome/${major}.0.0.0 Safari/537.36`,
      platform: 'MacIntel',
      metadata: {
        brands: [
          { brand: 'Chromium', version: major },
          { brand: 'Google Chrome', version: major },
        ],
        fullVersionList: [
          { brand: 'Chromium', version: `${major}.0.0.0` },
          { brand: 'Google Chrome', version: `${major}.0.0.0` },
        ],
        platform: 'macOS',
        platformVersion: '15.0.0',
        architecture: 'x86',
        model: '',
        mobile: false,
        bitness: '64',
        wow64: false,
      },
    }
  }

  if (isMobile) {
    // A mobile preset without a known platform still benefits from touch, but
    // no UA override is applied because we cannot make a believable claim.
    return null
  }

  return null
}
