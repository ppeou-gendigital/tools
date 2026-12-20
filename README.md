# AEM Jump

Chrome extension (Manifest V3) that reads the current AEM author URL and lists
every useful destination for it: editor, preview, disabled mode, consoles,
page management, components/templates, and developer tools.

Built with React (plain JavaScript), Mantine, and Vite via
`@crxjs/vite-plugin`.

The popup uses a tight single-column layout: 300px wide and sized to its
content up to Chrome's 600px popup maximum (the toolbar and footer stick while
the document scrolls):

- search/filter (`/` to focus, `Esc` to clear)
- collapsible groups, persisted in `chrome.storage.local`
- drag groups by the handle in each header to reorder them; the order is
  persisted in `chrome.storage.local` as `aemJump.groupOrder` and reordering
  is paused while a filter is active
- pinnable links, persisted in `chrome.storage.local`
- Tabler icons and tooltips for every destination
- disabled destinations stay in place with a reason on hover
- query-param actions ("Disabled mode", "Disable A/B testing", "Bust page
  cache") have no AEM guard, so they also work on vanity and rewritten URLs;
  they target the rendered page when the URL has a `/content` path and the
  current URL otherwise
- single-key shortcuts for common destinations (`E` edit, `P` properties,
  `D` disabled, `C` CRX/DE, `S` sites, `A` assets, and more in tooltips)
- paste an AEM author URL when the current tab is a publish, preview, or
  non-AEM page
- author consoles count as AEM even without a `/content` path —
  `/aem/start.html`, `/crx/…`, `/system/console`, `/sites.html`, `/editor.html`,
  `/mnt/overlay/…` and the default 4502/4503 ports — so console and developer
  links are enabled there; page-only links explain that they need a content page
- theme switcher with four modes (light, dark, system, sunrise/sunset),
  persisted in `chrome.storage.local` as `aemJump.colorScheme`
  - `system` follows the OS `prefers-color-scheme` and updates live
  - `sunrise/sunset` uses light from 06:00–18:00 local time and dark otherwise,
    rechecked every minute
- arrow-key navigation across available links, `F` to pin/unpin

### Device size tester

The footer's device button opens a second view that renders the current tab at
popular viewport sizes, grouped into **Phones, Tablets, Laptops, Small desktop,
Large desktop** and edited in `public/devices.json`.

- **Auto** emulates phones exactly and resizes the real window for larger
  presets when they fit on screen.
- **Emulate** uses the DevTools protocol
  (`Emulation.setDeviceMetricsOverride`) for an exact viewport, DPR, touch and
  optional mobile user agent.
- **Window** resizes the browser window (approximate: browser chrome is
  included, and Chrome cannot shrink a window below ~400px on macOS or ~500px
  on Windows).
- Rotate swaps width/height; Reset restores the viewport, user agent and window
  bounds.
- Pin frequently used sizes; pins sort to the top. Custom width/height pairs are
  saved in `chrome.storage.local`.
- The popup remembers that it was left on the device tester, and which device
  groups were expanded, so reopening it lands back there. The view choice lives
  in `localStorage` so it applies before the first paint; `?view=devices` /
  `?view=links` still override it for previews.

Emulation shows Chrome's "AEM Jump started debugging this browser" infobar and
cannot be combined with DevTools on the same tab; `chrome://` and Web Store
pages cannot be attached. The applied size survives navigating the tab until
Reset or tab close.

The size is applied to the **active tab**, so open the popup while a normal
website is in front — not `chrome://extensions` or the Web Store. After pulling
a new build, click **Reload** on chrome://extensions so Chrome picks up the
`debugger` permission; the device view shows a Retry banner when the service
worker has not started yet.

### Media previews

Two ways to inspect the images and videos a page loads without opening the
Network panel:

- **Hover card** — hover an `<img>`, `<picture>`, `<video>`, `<audio>`,
  `<object>`/`<embed>`, or an inline `<svg>` on the rendered page for 350 ms
  (hold Alt/Option to skip the delay). The card shows the cached thumbnail,
  natural vs rendered size, format, transferred weight when the browser
  reports it, alt text, `srcset`/`<source>` count, and the AEM DAM path with
  its rendition name. Buttons copy the URL or DAM path, open the asset, and
  jump to the Assets console on author hosts. Hover previews are always on;
  there is no separate toggle.
- **Popup → Media** — the footer's photo button opens a third view that
  live-scans the current tab (refreshing every 4 s) and lists its media. Hover a
  row to draw an orange pointer around the element on the page and show the
  preview card next to it; click a row to scroll the page to that element and
  flash it. Filter by kind or text; the list follows the page as it changes.
- **DevTools → Media panel** — the same list inside DevTools, with a large
  preview pane, broken/lazy filters and a backgrounds toggle. Useful when you
  want the list and the big asset side by side. DevTools cannot preview
  hovered nodes in the Elements tree — no extension can — so use the popup view
  (or the page hover card) while inspecting markup.

Media support at a glance:

- `<img>` with `srcset`/`<picture>`, `<video>` with poster or first frame,
  `<audio>` with an inline player, and `<object>`/`<embed>` when their type or
  extension is image, video or audio.
- Inline `<svg>`: viewBox, `<use>` references, rendered size, a serialized
  thumbnail and **Copy SVG** on the card. Page layout CSS is stripped from the
  serialized copy, so `position`/`inset` on the live element cannot offset the
  thumbnail. SVGs over 60 KB of markup get facts but no thumbnail; over 200 KB
  the markup is truncated before copying. Inline SVG under 32 px per side is
  treated as an icon and skipped by the panel (the hover card skips under
  24 px unless you hold Alt).
- Not collected: `<canvas>` (no source URL), PDFs and other `<object>` payloads
  that are not media, and iframe URLs themselves (their contents are crawled
  when the frame runs the content script).

Details worth knowing:

- AEM's lazy loader keeps a tiny data-URI placeholder in `src` and the real
  asset in `data-src`; the card reports the real target and flags the state.
- Background scanning is bounded (4 000 media items, 6 000 candidate elements)
  and skips anything under 24 px, so icon sprites stay quiet.
- The panel lists all frames (AEM's editor uses iframes); the hover card works
  inside a frame too.
- Reveal needs the page's content script, so it works on http(s) pages. Local
  files need **Allow access to file URLs** enabled on `chrome://extensions` —
  this also applies to hovering a `file://` prototype.
- Reloading the extension from `chrome://extensions` leaves old content scripts
  orphaned; refresh open tabs (and reopen DevTools) before expecting previews
  again.
- Assets console links only appear for author-style hosts (`author-*`, ports
  4502/4503).
- The content script gives the extension access to http(s) and file pages. It
  only reads the DOM when you hover an element or open the Media panel.

## Develop

```bash
npm install
npm run icons     # regenerate public/icons PNGs
npm run dev       # Vite dev server with extension HMR
npm test          # node:test suites for the URL engine, devices and background
npm run build     # production build into dist/
```

Load `dist/` via **chrome://extensions → Developer mode → Load unpacked**.
The popup is fixed at Chrome's maximum size, 800×600.

Preview the popup UI in a normal tab by serving `dist/` and opening
`popup.html?url=<encoded AEM URL>` (the Chrome API check is bypassed in that case).

```bash
python3 -m http.server 4173 --directory dist
# http://localhost:4173/popup.html?url=https%3A%2F%2Fauthor.example.com%2Feditor.html%2Fcontent%2Fmysite%2Fus%2Fen%2Fpage.html
# add &view=devices (device tester) or &view=media (media list preview) to open a view
```

The Media panel only works inside DevTools (`chrome.devtools` is unavailable in
a normal tab), so it ships as `devtools.html` + `panel.html` and cannot be
previewed over HTTP. Load the unpacked `dist/`, open DevTools on any page, and
pick the **Media** tab.

## Editing device sizes

`public/devices.json` is copied to `dist/devices.json` at build time and fetched
at runtime, so an unpacked install can edit `dist/devices.json` and reload from
the popup's refresh button without rebuilding. Array order drives UI order.

```json
{
  "version": 1,
  "groups": [
    {
      "id": "phones",
      "label": "Phones",
      "icon": "phone",
      "collapsed": true,
      "defaults": { "mobile": true, "dpr": 3, "platform": "android" },
      "presets": [
        {
          "id": "iphone-17",
          "label": "iPhone 17",
          "width": 402,
          "height": 874,
          "dpr": 3,
          "platform": "ios",
          "aliases": ["17"]
        }
      ]
    }
  ]
}
```

- `icon` is one of `phone`, `tablet`, `laptop`, `desktop`, `monitor`.
- `defaults.mobile` / `defaults.dpr` / `defaults.platform` apply to presets that
  do not set their own value.
- `width` is required and must be a positive whole number. `height` is optional;
  omit it to keep the current viewport height.
- `platform` (`ios`, `ipados`, `android`, `windows`, `mac`, `none`) selects the
  user agent used by the Mobile UA switch.
- Optional preset fields: `aliases` (extra search terms), `hidden` (keep the
  entry but hide it), `estimated` (mark unconfirmed 2026 viewports; shown as
  "est." in the list).
- Invalid entries are skipped and reported in the popup; the rest still load.
- `width`/`height` are CSS pixels of the *viewport*, not physical pixels. When a
  vendor publishes only a physical resolution, divide by the DPR and round.

Window mode adds browser chrome to the preset size and clamps to the display;
it is approximate by design. Use Emulate when the exact viewport matters.

## Adding a rewrite

Rules live in `src/lib/aem/rules.js`. A rule is:

```js
{
  id: 'myLink',            // unique
  group: 'page',           // must exist in groups.js
  label: 'My link',
  icon: 'pencil',          // key from icons.js
  shortcut: 'm',           // optional single letter, must be unique
  description: 'Optional subtitle',
  reason: (ctx) => 'Why this link is unavailable', // optional
  build: (ctx) => (ctx.hasResource ? `${ctx.origin}${ctx.path}.html` : null),
}
```

- Array position in `rules.js` is the order inside its group.
- Array position in `groups.js` is the group order.
- `build` returns `href` or `null`; `null` means "not applicable to this URL".
  The rule still renders, as a disabled button, so groups and link placement
  stay stable across URLs.
- `disabledReason` shown in the tooltip comes from `reason(ctx)` when provided,
  otherwise from the generic DAM/non-AEM fallbacks in `registry.js`.
- `shortcut` letters are shown in tooltips, exposed as `aria-keyshortcuts`,
  and validated for uniqueness at load time.
- No sorting, no `order` field — position is the data.

## Layout

```
src/lib/aem/
  parse.js      URL -> facts (traditional, AEM Cloud, Universal Editor)
  context.js    derived fields used by rules (path, item, q, disableQ, ...)
  guards.js     shared applicability checks
  groups.js     ordered groups
  rules.js      ordered rule registry (label, icon, shortcut, reason)
  icons.js      rule icon name -> Tabler component
  order.js      pure group reorder helpers (drag result -> stored order)
  registry.js   pure buildAemLinkGroups(url) -> { parsed, groups }
src/lib/devices/
  schema.js     devices.json normalization, filtering, custom presets
  plan.js       window sizing, mode choice, orientation, user agents
  client.js     popup -> background messages and catalog loading
src/lib/media/
  preview.js    DOM record -> descriptor, DAM paths, card placement, formatting
  crawl.js      document -> media list (images, videos, backgrounds, dedupe)
  client.js     DevTools panel -> background messages
src/content/
  page.js       hover intent, settings sync, media:collect/reveal messages
  card.js       shadow-DOM hover card, copy/open actions
src/devtools/
  page.js       devtools_page bootstrap: registers the Media panel
  main.jsx      panel shell and theme
  panel.css     panel layout (list + detail split)
src/background/
  index.js      debugger attach/detach, emulation, window resize, media relay
src/components/
  GroupCard.jsx      collapsible group card
  LinkRow.jsx        icon-only link button, pin star, tooltip metadata
  DevicePanel.jsx    device view: mode, search, pins, custom sizes
  DeviceGroupCard.jsx collapsible device group
  DeviceRow.jsx      device row with dimensions and pin star
  MediaView.jsx      popup media list: live scan, hover-to-point, click-to-reveal
  MediaPanel.jsx     DevTools list, filters, selection, refresh
  MediaRow.jsx       thumbnail row with size/format/DAM/state flags (both views)
  MediaDetail.jsx    large preview, facts, DAM path, srcset/source breakdown
src/hooks/
  useChromeStorage.js  persisted UI state with a dev fallback
  useDeviceCatalog.js  loads and normalizes devices.json
  useSystemDark.js     live prefers-color-scheme listener
src/lib/color-mode.js shared light/dark/sunrise resolution
src/App.jsx     popup shell (chrome.tabs, search, favorites, keyboard, view)
src/theme.js    dense Mantine theme (orange accent, compact type)
src/styles.css  popup sizing and icon-grid/card/device styles
src/media.css   shared media row styles (popup and panel)
devtools.html   invisible DevTools page (no UI)
panel.html      Media panel page loaded by devtools.html
public/devices.json  editable device catalog
```
