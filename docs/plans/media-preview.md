# Local Ops — Page Media Preview

Port of the media preview feature built in `aem-browser-ext` into `local-ops`.
This is the design record and the implementation checklist; see **Status** at the
end for what shipped.

## Goal

From Local Ops, see and point at every image, video, audio file and inline SVG
on the page behind the popup:

- **Media view in the popup** — scan the active tab, list its media, hover a row
  to outline the element on the page and show a preview card beside it, click a
  row to scroll the page to it and flash it.
- **Optional: DevTools panel** — the same list inside DevTools with a large
  preview pane (chromium only, out of scope for the first pass).

Previews are driven by the list only: hovering media on the page itself does
nothing. The card appears when a row points at an element (and follows it while
the page scrolls), which keeps the page untouched until the popup asks.

Everything works with the local server down: this is a browser-side feature and
must not sit behind `ConnectionGate`.

## Source of truth

Repo: `/Users/piseth.peou/codes/i/tools/aem-browser-ext`
Commit: `7513dae` — `feat(media): hover, popup and DevTools previews for page media`
(branch `tool/aem-browser-ext`, pushed). A follow-up on the same branch removes
the page-side hover card (the popup list becomes the only trigger) and fixes
`<picture>` source counts; read the **branch head**, not just that commit, when
porting `src/content/page.js`.

| Module | Lines | Role |
| --- | --- | --- |
| `src/lib/media/preview.js` | 628 | DOM record → descriptor, DAM/rendition parsing, card placement, formatting |
| `src/lib/media/crawl.js` | 118 | document → media list (images, video, audio, object/embed, inline SVG, backgrounds, dedupe, in-view flag) |
| `src/lib/media/client.js` | 66 | popup/panel → worker messaging with cold-worker retry |
| `src/content/page.js` | 238 | `media:collect/report/highlight/reveal`, pointer box, pinning, scroll follow |
| `src/content/card.js` | 615 | shadow-DOM preview card, thumbnail/video/audio preview, copy/open actions |
| `src/components/MediaView.jsx` | 277 | popup list: live scan, hover-to-point, click-to-reveal, filters |
| `src/components/MediaPanel.jsx` | 316 | DevTools list (optional here) |
| `src/components/MediaDetail.jsx` | 321 | large preview + facts (optional here) |
| `src/components/MediaRow.jsx` | 80 | one row: thumbnail, name, dimensions/format, DAM, state flags |
| `src/media.css` | 150 | row styles shared by popup and panel |
| worker relay | ~120 | inside `src/background/index.js`: per-frame aggregation, injection fallback |
| tests | 4 files | 91 `node:test` cases across the repo; media adds ~30 |

User-facing docs live in that repo's README under **Media previews**.

## Behavior that must survive the port

- **Descriptor** (plain JSON, crosses `runtime` messaging):

  ```js
  {
    kind: 'image' | 'video' | 'audio' | 'svg' | 'background',
    url, format, fileName, alt, label,          // label = tag#id.class
    natural: {width, height},                   // viewBox for inline SVG
    rendered: {width, height},
    bytes, poster, duration, muted, loop, controls, autoplay,
    srcset, sizes, sources: [{src, srcset, media, sizes, type}],
    damPath, rendition, renditionLabel, assetName,
    inline, previewUrl, viewBox, useRefs,
    flags: {broken, pending, placeholder, tracker, hidden, tiny, scaledUp, hasSources, background, inline},
    elementIndex, count, inView,
  }
  ```

- **AEM value**: `/content/dam/…` asset path plus rendition (`cq5dam.web.1280.1280.jpeg` → `web 1280×1280`); Assets console link only for `author-*` or ports 4502/4503.
- **Lazy placeholders**: when `src` is a tiny data URI and `data-src` exists, show the real target and flag it.
- **Inline SVG**: viewBox, `<use>` refs, serde thumbnail, **Copy SVG**. Page `style` is stripped from a clone before serializing, otherwise `position/inset` offsets the image.
- **Media types**: `<img>`/`<picture>`/`srcset`, `<video>` (poster or first frame), `<audio>` (inline player), `<object>`/`<embed>` by type/extension, CSS `background-image`.
- **Pinned row**: hover a row → outline box + card pinned to that element; scrolling follows it; pointer down on the page releases it.
- **Offscreen rows** carry an `offscreen` badge; hovering them cannot draw, clicking scrolls (`reveal`).

## Fit with Local Ops

- Popup is fixed at **800×600** (`html.popup-root` in `src/styles.css`) — bigger than AEM Jump's 300px, so a **two-column list + preview** fits; consider that instead of hover-only pointing.
- Views today are `links` and `devices`: `VIEW_KEY = 'ops.view'` in `src/Popup.jsx`, `initialView()` reads `?view=`, `changeView()` persists, `view === 'devices'` renders `DevicePanel`, footer has a single view toggle. Add `'media'` to the same three places.
- The popup resolves the target tab once via `activeTabInfo()` (`src/lib/extension.js`); reuse it for scans.
- Browser API goes through `ext` (`src/lib/webext.js`), never `chrome.*` directly. `debuggerApi()` already shows the Chromium-only check pattern.
- `src/sw.js` registers listeners **synchronously** at the top (`registerDeviceWorker()`); add `registerMediaWorker()` next to it for the same cold-worker reason.
- Manifest today: `storage`, `alarms`, `activeTab`, `debugger`; host permissions only for `127.0.0.1:7681` / `localhost:7681`; no content scripts.
- Firefox/Safari builds exist (`BROWSER=… vite build` + packaging scripts). Verify `scripting.executeScript` and the content-script loader there before claiming parity.
- No server work: no routes, no state, no auth.

## Permission strategy (decide first)

There is a packaging constraint that decides this, so read it before promising a
permission-light build:

> **crxjs hashes emitted chunk names, and `scripting.executeScript({files})`
> needs a path that is known at runtime.** The only reliable way to know that
> path is a manifest `content_scripts` entry — which itself grants host access.
> AEM Jump's worker reads `getManifest().content_scripts[0].js[0]` and injects
> exactly that loader into stale tabs.

So the realistic choices are:

**A. Declare the content script — recommended.**
`content_scripts` for `http/https/file`, `all_frames: true`, plus matching
`host_permissions`. The script is inert until the popup sends a message; its only
job is answering `media:*` and drawing the pointer/card. It also makes
on-demand injection work for stale tabs. Cost: Chrome's “read and change all your
data on all websites” warning on install. This is the only option that supports
cross-origin iframes without extra work.

**B. Stay `activeTab`-only (no broad warning).**
The toolbar click grants the active tab, and `scripting` can inject into it — but
only with a **self-contained function** (`executeScript({func})`), because a
module import needs a known filename. That means either duplicating the crawler
and card into one serializable function, or adding a build step that emits the
content entry under a fixed name (e.g. a post-build copy plus a
`web_accessible_resources` entry). You also lose cross-origin iframe crawls.

Because previews are popup-driven, a declared content script does no work in the
background — but it still costs the host warning. Rule of thumb: take A for the
fastest path, take B only if that warning is unacceptable and you own the
fixed-name build.

## Architecture

```
popup Media view ──media:list/highlight/reveal──► worker relay
                                                     │  tabs.sendMessage (all frames)
                                                     ▼
                                        content script (page)
                                          ├─ crawlDocument(document) → descriptors
                                          ├─ pinned preview card (shadow DOM)
                                          └─ pointer box / reveal
```

Messages (keep names identical to AEM Jump so the modules port unchanged):

| Message | Direction | Payload | Notes |
| --- | --- | --- | --- |
| `media:list` | popup → worker | `{tabId, includeBackgrounds}` | worker broadcasts `media:collect`, aggregates `media:report` for ~150 ms after the last frame, 900 ms cap |
| `media:collect` | worker → frames | `{includeBackgrounds}` | every frame crawls and replies with a separate `media:report` |
| `media:report` | frame → worker | `{frameToken, frameUrl, items}` | keyed by `sender.frameId`; `tabs.sendMessage` only returns the *first* frame's response, hence the side channel |
| `media:highlight` | popup → worker → frames | `{id, on}` | owner frame draws/removes the outline and pins the card; `id` is `${frameToken}:${elementIndex}` |
| `media:reveal` | popup → worker → frames | `{id}` | scrolls + flashes; treat as fire-and-forget (`found:false` from the main frame is not an error) |

Worker also needs `injectContentScript(tabId)`: on `tabs.sendMessage` failure,
inject the manifest's own loader with `executeScript({target:{tabId, allFrames:true}, files})`
and retry once. That is what makes tabs opened before install/reload work.

## Suggested files in local-ops

```
src/lib/media/preview.js        port as-is (rename imports only)
src/lib/media/crawl.js          port as-is
src/lib/media/client.js         port; swap to `ext` + `ops.` naming if desired
src/lib/media/preview.test.mjs  port (18 tests, node:test)
src/lib/media/crawl.test.mjs    port (7 tests)
src/content/page.js             port; keep the dataset marker for support
src/content/card.js             port unchanged
src/media.css                   port; reuse Local Ops tokens where rows are visible
src/components/media/MediaRow.jsx  port
src/components/media/MediaView.jsx popup view; 800×600 → list + preview split
src/media/background.js         new: relay + injection fallback, `registerMediaWorker()`
src/sw.js                       add `registerMediaWorker()` next to devices
src/Popup.jsx                   add 'media' view, footer toggle, tab wiring
manifest.json                   content_scripts entry (strategy A) or fixed-name build (strategy B)
```

Keep the content script **plain DOM** (no React, no Mantine): Mantine injects
styles into `document.head`, which cannot style a shadow root, and the card must
not inherit page CSS. Shadow DOM + constructed stylesheet is the whole trick.

## Phases

**Phase 0 — decide A vs B** (above) and whether the popup gets a preview pane
next to the list. The 800×600 popup can afford it; AEM Jump's 300px could not.
Pick A unless the broad host warning is unacceptable.

**Phase 1 — pure engine.** Port `preview.js`, `crawl.js` and their tests. No UI.
Run `npm test`; they are dependency-free and pass in Node.

**Phase 2 — popup list + pointer/preview (strategy A).**
1. `src/media/background.js` with `registerMediaWorker()`; call it from `sw.js`
   before any `await`.
2. Manifest `content_scripts` entry so crxjs bundles it and rewrites the path.
   Use a distinct basename (`src/content/page.js`, never another `index.js`).
   The worker reads that path from `getManifest()` for on-demand injection.
3. `MediaView` in the popup with `changeView('media')`, a footer toggle, and a
   `VIEW_KEY` branch. Keep it outside `ConnectionGate`.
4. Hover → `media:highlight`, click → `media:reveal`, poll every 4 s while open,
   clear on unmount.
5. No page-side hover listeners: the content script must stay inert until a
   `media:*` message arrives.

**Phase 3 — cross-browser hardening.** Build Firefox and Safari, confirm the
crxjs loader import runs in a content script there, and that `browser.scripting`
injects for stale tabs. File access messaging is Chromium-specific; keep it
factual instead of “enable this toggle” when another browser is in use.

**Phase 4 — DevTools panel (optional, chromium).** `devtools_page` +
`chrome.devtools.panels.create`; reuse `MediaPanel`/`MediaDetail` and the
`inspectedWindow.tabId` instead of `activeTabInfo()`. Firefox supports the same
API set; Safari conversion may not.

**Phase 5 — docs.** README section, `docs/plans/media-preview.md` status.

## Gotchas already paid for upstream

1. **Entry basenames must be unique.** Two entry files named `index.js`
   (content + worker) made crxjs wire `service-worker-loader.js` to the content
   chunk; Chrome reported *“Service worker registration failed. Status code:
   15”*. Name them `page.js` / `sw.js`, never two `index.js`.
2. **SVG previews**: serialize a clone, strip `style`, default `width`/`height`
   from `viewBox`; cap markup (200 KB) and thumbnail (60 KB). Otherwise page
   `position: fixed` shifts the artwork and the thumbnail looks cropped.
3. **Pinned card**: `scroll` should reposition, not hide, while a popup row is
   pinned; `pointerdown` on the page releases the pin.
4. **Frame replies**: never trust `found:false` from `tabs.sendMessage`; it is
   only the first frame that answered. Treat reveal/highlight as broadcasts.
5. **Dedupe by `kind|url`** and keep `count`; identical icons collapse into one
   row (inline SVG keys on markup, not URL).
6. **Backgrounds**: bounded scan (4 000 items / 6 000 elements), skip SVG
   internals and anything under 24 px; always optional.
7. **`file://`** needs “Allow access to file URLs” for both content scripts and
   `executeScript`; surface Chrome's own error text instead of guessing.
8. **Polling**: 4 s while the Media view is open only; stop on unmount. Each scan
   is a full frame broadcast, not a cache hit.

Paid for during the Local Ops port:

9. **Two `onMessage` listeners race.** Device and media workers share one
   channel; a handler that answers every message (including `{ok:false}` for
   unknown types) can win the response race against the async owner. Each
   listener must claim its own prefix and return `undefined` otherwise.
10. **`executeScript({files})` resolves before the loader's dynamic `import()`
   finishes.** Sending work immediately after injection can still find no
   receiver. Ping until the scanner answers (up to ~400 ms), then send.
11. **crxjs only creates a loader path for a declared content script.** A
   localhost-only `content_scripts` entry is enough to learn the path without a
   host grant, provided `web_accessible_resources` is broad enough for the
   loader's chunk to import on any page.

## Permissions diff (strategy A)

```diff
   "permissions": [
     "storage",
     "alarms",
     "activeTab",
-    "debugger"
+    "debugger",
+    "scripting"
   ],
+  "content_scripts": [
+    {
+      "matches": ["http://*/*", "https://*/*", "file:///*"],
+      "js": ["src/content/page.js"],
+      "run_at": "document_idle",
+      "all_frames": true
+    }
+  ],
   "host_permissions": [
     "http://127.0.0.1:7681/*",
     "http://localhost:7681/*",
+    "http://*/*",
+    "https://*/*",
+    "file:///*"
   ],
```

Strategy B keeps only `scripting` and the localhost host permissions; nothing
else changes in the manifest, at the cost of the fixed-filename build step.

> **Shipped variant (B, no fixed-name build).** The build step turned out to be
> unnecessary. crxjs emits a classic loader at a manifest-known path, so
> declaring the content script for `127.0.0.1`/`localhost` only is enough to
> learn that path — and those hosts are already in `host_permissions`, so the
> match grants nothing new. The worker reads
> `getManifest().content_scripts[0].js` and injects it under `activeTab`. A
> broad `web_accessible_resources` entry (`assets/*`) lets the loader dynamic
> `import()` its hashed chunk on any page; WAR grants no host access and adds
> no install warning. See `src/media/background.js`.

Safari conversions may rewrite `web_accessible_resources`; re-verify the
content-script loader import after `npm run safari:project`.

## Tests to port / add

- `preview.test.mjs` — descriptors, DAM/rendition, SVG clone + data URI, audio,
  object/embed, formatting, `positionCard` clamping.
- `crawl.test.mjs` — selectors, dedupe/count, nested SVG skip, icon-size skip,
  in-view flag.
- `src/media/background.test.mjs` — mock `ext` like
  `src/devices/background.test.mjs`: list aggregation across frames, injection
  on a stale tab, highlight/reveal forwarding, missing `tabId` errors.
- No DOM test library in either repo, so the card and highlight paths are
  verified manually (AEM Jump used headless Chrome screenshots).

## Manual verification

1. Page with `<picture>` + `srcset`, a lazy image, a video with and without
   poster, an audio element, an inline SVG logo, a CSS background hero.
2. Open the popup → Media: counts, formats, DAM paths, `INLINE`/`AUDIO`/`BROKEN`
   badges.
3. Hover rows: outline follows the element, card appears, scrolling with the
   pointer held over the list keeps it pinned.
4. Click an offscreen row: page scrolls and flashes.
5. Close the popup: outline/card disappear.
6. `file://` page: works only with file access on; otherwise Chrome's message is
   shown in the yellow box.
7. Firefox build: same list; verify the injected loader actually runs.

## Open questions

- Accept the broad host warning (strategy A) or invest in the fixed-name build
  (strategy B)? Local Ops is deliberately permission-conservative, so this needs
  an explicit call.
- Should media scanning respect the device emulation viewport (card placement)
  or always use the real window box?
- Is a DevTools panel worth maintaining a second surface for three browser
  targets?

## Status

Shipped as a third popup view (`view === 'media'`), activeTab-only.

- **Engine** — `src/lib/media/preview.js` and `crawl.js` ported unchanged, with
  26 tests in `src/lib/media/*.test.mjs`. The `npm test` glob now covers
  `src/lib/media/` and `src/media/`.
- **Worker** — `src/media/background.js` (`media:list/collect/report/
  highlight/reveal`) with on-demand injection and a main-frame fallback;
  `registerMediaWorker()` runs synchronously from `src/sw.js`.
- **Scanner** — `src/content/page.js` and `card.js`, namespaced to Local Ops
  (`dataset.opsMedia`, `localops-media-preview-host`) so the extension can
  coexist with AEM Jump on one page.
- **Popup** — `src/components/media/{MediaView,MediaRow,MediaPreview}.jsx`, a
  three-view footer, `?view=media`, and styles merged into `src/styles.css`.
  The view is rendered before the connection gate, so it works with the server
  down.
- **Preview pane** — the list and a 300px pane split the popup, mirroring the
  device tester. The pane is the fix for the card being hidden behind the
  popup: hover fills it, click pins it, and every row carries **Copy URL** and
  **Open** (the pane adds **Copy path** and **Assets**). The popup sends
  `card: false` with `media:highlight`, so the page keeps only the pointer box;
  `card.js` still draws its card for callers that omit the flag.
- **Declared sources** — `<source>`/`srcset` entries are annotated with absolute
  URLs and marked `selected` when one matches `currentSrc`, so the pane can show
  which candidate the browser actually used ("using"), dim the ones a
  `<source media>` query rules out, and list per-source `type`/`sizes`. When
  nothing loaded (`currentSrc` and `src` both empty), the descriptor falls back
  to the first eligible `<source>` candidate, then the img's own srcset, so the
  row is kept instead of dropped by the crawler; those carry `flags.fallback`
  and a **declared** badge.
- **Manifest** — strategy B as noted above: `scripting`, a localhost-only
  content-script entry as a path carrier, and broad WAR. `host_permissions`
  did not change.
- **Tests** — 359 total, including 8 worker tests in
  `src/media/background.test.mjs`.
- **Not built** — the DevTools panel. The popup pane covers the preview need.

Source feature: `aem-browser-ext` at `7513dae` plus the popup-only follow-up on
the same branch.
