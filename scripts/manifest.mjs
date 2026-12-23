// Chrome's manifest.json is the source of truth. Firefox and Safari need a few
// keys reshaped: no `debugger` permission (they have no CDP), an event-page
// background instead of a service worker, and `scripting` so Window mode can
// measure the real browser chrome.

export const BROWSERS = ['chrome', 'firefox', 'safari']

const OUTPUT_DIR = {
  chrome: 'dist',
  firefox: 'dist-firefox',
  safari: 'dist-safari',
}

const GECKO_ID = 'local-ops@pisethdev.local'

// Icon sizes each host actually draws, so every slot gets a native render:
//   Chrome   16/32 toolbar, 48 management page, 128 store
//   Firefox  16/32 toolbar, 48/64 add-ons, 128 store
//   Safari   19/38 toolbar (1x/2x), 48/96 preferences, 64 websites pane and
//            tab, 128/256/512 store
// Safari stretches whatever it gets, and a stretched 16 is what made the
// toolbar item look soft.
const ICON_SIZES = {
  chrome: [16, 32, 48, 128],
  firefox: [16, 32, 48, 64, 128],
  safari: [16, 19, 32, 38, 48, 64, 96, 128, 256, 512],
}

export function browserFromEnv(value) {
  const browser = String(value ?? 'chrome').toLowerCase()
  return BROWSERS.includes(browser) ? browser : 'chrome'
}

export function outputDir(browser) {
  return OUTPUT_DIR[browserFromEnv(browser)]
}

// CRXJS only knows "chrome" and "firefox"; Safari takes the Firefox shape
// (event page, no CDP) and is converted to an Xcode project afterwards.
export function crxBrowser(browser) {
  return browserFromEnv(browser) === 'chrome' ? 'chrome' : 'firefox'
}

export function iconMap(browser) {
  return Object.fromEntries(
    ICON_SIZES[browserFromEnv(browser)].map((size) => [
      size,
      `icons/icon-${size}.png`,
    ]),
  )
}

function withoutDebugger(manifest) {
  return (manifest.permissions ?? []).filter(
    (permission) => permission !== 'debugger',
  )
}

export function buildManifest(base, browser = 'chrome') {
  const target = browserFromEnv(browser)
  if (target === 'chrome') return base

  const manifest = structuredClone(base)

  manifest.permissions = withoutDebugger(manifest)
  if (!manifest.permissions.includes('scripting')) {
    manifest.permissions.push('scripting')
  }

  const icons = iconMap(target)
  manifest.icons = icons
  manifest.action = {
    ...manifest.action,
    default_icon: icons,
  }

  // Firefox and Safari run MV3 backgrounds as an event page (a module), not as
  // a service worker.
  manifest.background = {
    scripts: ['src/sw.js'],
    type: 'module',
  }

  if (target === 'firefox') {
    manifest.browser_specific_settings = {
      gecko: {
        id: GECKO_ID,
        // Firefox 140 is the floor for the AMO data-collection declaration.
        strict_min_version: '140.0',
        // AMO requires a data-collection declaration for new extensions.
        // Local Ops talks only to the 127.0.0.1 server the user runs.
        data_collection_permissions: {
          required: ['none'],
        },
      },
    }
  }

  return manifest
}
