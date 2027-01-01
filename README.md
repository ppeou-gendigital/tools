# Local Ops

A Chrome extension that puts buttons for this Mac on your toolbar: start, stop,
and restart the local AEM Author/Publish instances, launch debug browsers, run
maintenance scripts, open project folders in your editor, watch system health
and listening ports, render any page at a phone, tablet, or desktop viewport,
and list the images, video, audio and inline SVG a page loads.

The extension never runs a command itself. A small Node service listens on
`127.0.0.1:23001`, keeps a token, and does the process work. Browsers cannot
start processes, so this split is what makes "click a button, run a script"
possible without installing a native app.

```
┌─────────────────────────────────┐
│ toolbar popup      dashboard    │   React 19 · Mantine 9 · Tabler
│ chrome-extension://…/app.html   │
└───────────────┬─────────────────┘
                │  fetch + X-Token
                ▼
┌─────────────────────────────────┐
│ server/  ·  127.0.0.1:23001     │
│  services.mjs   probes + start/stop
│  jobs.mjs       spawn(argv) + SSE log stream
│  projects.mjs   folder scan + app handlers
│  system.mjs     CPU, memory, disk, network
│  ports.mjs      lsof + ps listeners
└─────────────────────────────────┘
```

Status is always observed, never remembered: a service is up when its port
answers and its ready URL returns 2xx/3xx. That means instances started from
Terminal, from a previous dashboard, or by the quickstart scripts all show up
correctly.

## Install

Requires Node 20+ (tested on Node 24).

```bash
npm install
npm run icons     # writes public/icons/*.png, every size the hosts draw
npm run build     # writes dist/
```

Load the extension:

1. Open `chrome://extensions` and turn on **Developer mode**.
2. **Load unpacked** → pick this folder's `dist/`.
3. Start the server in a Terminal:

   ```bash
   npm run server
   ```

   On first run it creates the token and prints a pairing URL such as
   `http://127.0.0.1:23001/?t=4db0…1865`. The same URL is on
   `http://127.0.0.1:23001/` in a normal tab, with a **Copy connection URL**
   button; the token on its own is in `~/.config/local-ops/config.json`.
4. Open the extension: it probes `127.0.0.1:23001` and connects by itself,
   because the server trusts extension origins. Nothing to paste on a fresh
   install. **Settings** still accepts the 48-character token or the whole URL,
   for a server elsewhere or an older build; a paired browser sends it as
   `X-Token` from then on.

After that the popup is an 800×600 board in the dashboard's own clothes: the
same 72px head with the brand mark and subtitle on the left and the host dot,
address, refresh and theme on the right, the same canvas and the same tiles.
Under the head sit three unnamed lanes. The first holds one closed group, **Quick
actions**: a 2×2 **nc-ew-active** door that opens that project in Paseo, then
three 1×1 tiles — **AEM Author** (`Ae`, `RESTART`) and the **Chrome Dev** and
**Opera** debug browsers. The second holds two closed groups. **Device sizes**
is four xs breakpoint marks — 375, 768, 1024 and 1440 — that resize the browser
window to that breakpoint; the device class, width and matching height are in
the tooltip and the accessible name. **Media** is three xs doors — **Plex**, **NextPVR** and
**HDHomeRun** — that hand their URLs to the server and open in Firefox, not in
the popup's own Chrome window. The third is the **AEM lane**: the AEM Jump
registry for the author page in the front tab, in three heads (see below). The
lanes sit side by side at 800px; the board pans once a lane overflows. The
popup uses the board's geometry, packing and type at 80px — the same unit the
home board tops out at, so a tile is the same size in both views. Every tile
larger than xs keeps the same fields: an icon top-left, a name bottom-left, a
verb top-right, and a state light bottom-right; larger faces add the state word
and figure, a 4×2 adds a content line. Each keeps its state fill
(green running, amber for a browser without its flags, neutral stopped). The
board starts at the top left like home; the head and footer stay put. The
pinned set and the media links live in `src/lib/popupTiles.js`; the breakpoint
group lives in `public/devices.json`; the AEM registry is in `src/lib/aem/`.

The footer holds **Device sizes** (see below) and **Open dashboard**. The view
choice is remembered, so a popup opened on the tester stays there.

The dashboard is one board of lanes, with no tabs. The composition is yours:
`server/layout.json` lists the lanes, the closed groups inside each lane, and
the tile refs each group holds. The shipped file reads:

| Lane | Groups | Contents |
| --- | --- | --- |
| **AEM** | Author, Publish | status, Start/Stop/Restart/Open, error log for each instance |
| **Tools** | Browsers, Jobs | Chrome Dev and Opera debug tiles; one wide tile per job action |

A group is closed: nothing outside it may sit inside its block, and its tiles
pack in the order you wrote. A lane holds several groups (or a bare tile), and
its name is optional; a group's name is optional too, in which case it prints no
head. A tile ref names a service, a launcher, a job action, or a project folder
plus the app that opens it — `project/~/codes/nc-ew/nc-ew-active:paseo` — so
another folder is one line in the layout file. When a lane runs out of rows it
continues into a second 4-unit column, and a named group too tall for one column
continues with its head repeated. A missing or broken layout file falls back to
a derived default board and shows a warning under the pan instead of an empty
page.

Every tile carries a `category` declared in `server/actions.mjs` (or the layout
ref). The **Types** filter in the page head hides tiles inside groups and drops
whatever is left empty (nothing selected shows everything), and the choice is
remembered. **Projects**, **Monitor**, **Jobs**, and **Settings** sit next to
that filter and open their own views; the brand returns to the board.

The board uses Windows 8.1 tile sizes (small 1×1, medium 2×2, wide 4×2, large 4×4)
plus an icon-only **xs** mark, on 4-unit lanes kept in one row like the Start
screen. The grid is eight half-cell tracks: two halves and their shared gap make
one unit, so four xs marks fill one 1×1 tile and the older footprints keep their
exact pixels. The unit is 64–80px with
rows coming from the available height: it steps down 4px at a time only when a
tier's whole-lane floor would otherwise be cut, never up. Tiers guarantee 1, 2,
3, 4, or 5 whole columns plus a 10% peek (1.1 at 390px up to 5.1 above 2400px).
Units, lane gap and group-head style are Board settings, saved with the other
preferences. The board pans sideways while the page head stays put, by the
trackpad's natural scroll, a wheel, or the arrow/Home/End keys. There is no
snap: the board rests where the gesture leaves it, and the popup reopens at the
offset it last showed. The surface never pans by dragging — a press belongs to
the tile under it, so a click is always a click. Edge fades mark the hidden
side, and a 3px thumb fades in while the board moves and out again; its right
edge meets the track's right edge at the end of the board. It sits in the pan's
bottom padding, so it costs no row. Scrollbars elsewhere in the app are thin
and only ink while scrolling. The auto lane gap is 0.5u under 1200px and 1u
above.

### Firefox and Safari

The same source builds a Firefox add-on and a Safari web extension. Chrome stays
the target of `npm run build`; the other two get their own manifest.

| | Chrome, Edge, Opera | Firefox 115+ | Safari 16.4+ (macOS) |
| --- | --- | --- | --- |
| Popup at 800×600 | yes | yes | yes |
| Resize the browser window | yes | yes | yes |
| Exact viewport emulation | yes (CDP) | **no** | **no** |
| Build | `npm run build` → `dist/` | `npm run build:firefox` → `dist-firefox/` | `npm run build:safari` → `dist-safari/` |

Firefox and Safari ship no debugging protocol, so **Auto** and **Emulate** are
disabled there and the tester pins itself to **Window**: the popup's tile lane
already resizes the real window, which is the only path those browsers have. The
window chrome strip is measured on the target tab (`scripting.executeScript`,
`outerHeight − innerHeight`) instead of assumed, then clamped to a plausible
strip; a restricted page falls back to the platform estimate. Chrome keeps its
tuned constants, so its pixels and behaviour are unchanged.

Firefox:

```bash
npm run build:firefox      # dist-firefox/
npm run package:firefox    # artifacts/local-ops-firefox-<version>.zip for AMO
npm run sign:firefox       # signed .xpi, needs WEB_EXT_API_KEY / WEB_EXT_API_SECRET
```

Open `about:debugging#/runtime/this-firefox` → **Load Temporary Add-on** →
`dist-firefox/manifest.json`. The Firefox manifest drops the `debugger`
permission, adds `scripting`, runs the background as a module event page
(`background.scripts`, not a service worker), and carries
`browser_specific_settings.gecko` plus the data-collection declaration AMO
requires (`none`), so `strict_min_version` is Firefox 140.

A release Firefox refuses an unsigned add-on ("could not be installed because
it has not been verified"), so there are two ways in: the temporary add-on above
— no account, no signing, gone when Firefox restarts — or a signed build.
`npm run sign:firefox` uploads the unlisted build to AMO with the API key from
[addons.mozilla.org/developers/addon/api/key](https://addons.mozilla.org/developers/addon/api/key/)
and drops a signed `.xpi` in `artifacts/` that installs permanently. AMO rejects
a version it has already signed, so bump `version` in `manifest.json` before
signing a rebuild. Developer Edition and Nightly can instead set
`xpinstall.signatures.required` to `false` and install the unsigned build
directly; release Firefox ignores that pref.

Safari:

```bash
npm run build:safari       # dist-safari/ (the Firefox shape: event page, no CDP)
npm run safari:project     # safari/ Xcode project via safari-web-extension-converter
```

The converter ships with Xcode rather than the Command Line Tools; without it
the script prints the `xcode-select` step instead of a raw `xcrun` error. Open
the generated project, run the app once, then enable the extension in Safari →
Settings → Extensions. For local development turn on **Develop → Allow Unsigned
Extensions**; shipping a signed, notarized app needs an Apple Developer team and
is deliberately left out of the build. `safari/` and the `dist-*` folders are
gitignored.

Icons: `npm run icons` (`scripts/generate-icons.mjs`) renders the mark natively
at every size a host asks for — 16/32/48/128 for Chrome, 16/32/48/64/128 for
Firefox, and 16/19/32/38/48/64/96/128/256/512 for Safari. Safari draws the
toolbar item at 19 pt (38 px at 2x), so without those two slots it stretches a
16 and the item goes soft; `buildManifest` gives each target its own ladder.

### Debug browsers

The **Browsers** group holds two small 1×1 tiles side by side in the Tools lane.
A tile's tap runs that browser's primary verb (Launch,
Open, or Relaunch), and a `⋯` menu quits either browser after a confirmation.
Both are driven by `launcherActions` in `server/actions.mjs`:

| Tile | What it launches |
| --- | --- |
| **Chrome Dev** | `open -na …/Google Chrome --args --user-data-dir=~/tmp/chrome_dev --disable-web-security` |
| **Opera** | `open -a Opera --args --disable-web-security` (your normal profile) |

The tile reads the real process and its argv, so it can tell three cases apart:
not running (gray), running with the flag (green), and running without it
(amber, **Relaunch**). A browser only accepts `--disable-web-security` on a cold
start, which is why an already-running Opera needs **Relaunch** — that quits it
first. Quit and relaunch ask for confirmation, and each action appends to
`~/Library/Logs/Local Ops/<id>.launcher.log`.

These windows have CORS and same-origin checks turned off. Keep them for local
debugging and do not sign in there — especially Opera, where the flag applies
to your normal profile until you quit it.

### Device sizes

The popup's footer switches between the board, **Device sizes** and **Media**.
The choice is remembered in `localStorage` (`ops.view`), so the popup reopens
where you left it; `?view=devices` or `?view=media` on `popup.html` opens that
view directly. Everything here happens in the browser: no server call, no new
endpoint, and it keeps working while `npm run server` is stopped.

The tester acts on the tab **behind** the popup — the page you were looking at
when you clicked the toolbar icon.

The board's second lane is the fast path: **375 × 812**, **768 × 1024**,
**1024 × 768** and **1440 × 900**. A tile resizes the real browser window
(Window mode: `chrome.windows.update` plus an estimate of the browser chrome),
so the viewport is approximate, the popup usually closes on the resize, and a
375 request lands on about 400 because Chrome will not go narrower. The marks
are icon-only, like the AEM lane: hover names the device class, the breakpoint
and the action. The
live tile turns green and its tooltip offers the reset; reopen the popup and
click it again to restore the window. The lane rides on the board, so it appears
when the popup is connected; the tester below is the offline path. The same
group heads the tester's catalog.

Above **Device sizes** in that lane sits **Media**: **Plex**
(`http://10.10.1.21:32400`), **NextPVR** (`http://10.10.1.21:8866/`) and
**HDHomeRun** (`http://10.10.1.246/`). A tile posts its URL to
`POST /api/links/open`, and the server runs `open -a Firefox <url>` — one argv
element each, so the URL can never become a shell word. The same three links
are the `MEDIA_LINKS` list in `src/lib/popupTiles.js`.

| Mode | What it does |
| --- | --- |
| **Auto** (default) | Exact emulation for phones and tablets; a real window resize for larger presets that fit on the display |
| **Emulate** | Exact viewport via `chrome.debugger` and CDP `Emulation.setDeviceMetricsOverride`: CSS pixels, DPR, mobile flag, touch points, screen orientation. Chromium only |
| **Window** | `windows.update` with the browser chrome the platform estimates — or the strip measured on the tab in Firefox and Safari; approximate by design |

One click applies a preset. The active row shows a check, the right card shows
`LIVE` with the size and mode, and **Rotate** swaps width and height
(landscape). **Reset** clears the override (or restores the original window
bounds). If Chrome keeps the emulated width after clearing — seen on some
builds — the worker reloads the tab once so the real viewport returns.

**Mobile UA** sends a matching user agent (iPhone/iPad Safari, Android Chrome,
desktop Chrome) and reloads the page, so server-side mobile detection sees the
device too. Leave it off when you only want the viewport.

The catalog is `public/devices.json`, copied to `dist/devices.json` at build
time. Editing `dist/devices.json` and pressing the refresh button in the tester
rereads it with `cache: 'no-store'` — no rebuild needed. Six groups ship:
Device sizes (4: the breakpoint widths above), Phones (51), Tablets (17),
Laptops (10), Small desktop (9, up to 1680px), Large desktop (14, 1920px and
up). Groups can carry `defaults` (`mobile`, `dpr`, `platform`), and each preset
takes `id`, `label`, `width`, `height` (omit to keep the current height), `dpr`,
`platform`, `mobile`, `aliases`, `hidden`, and `estimated`. Widths and heights
are CSS pixels, never physical. Bad entries are skipped and reported in the
panel instead of breaking the list.

Your own state lives in `chrome.storage.local`:

| Key | Value |
| --- | --- |
| `ops.deviceMode` | `auto`, `emulate`, or `window` |
| `ops.deviceMobileUA` | send a mobile user agent with mobile presets |
| `ops.deviceFavorites` | pinned preset ids, shown in a **Pinned** group |
| `ops.deviceCustomSizes` | up to 12 custom width/height presets |
| `ops.deviceCollapsed` | per-group expand state |

Custom sizes are added from the right-hand card and apply immediately.

What to expect:

- The `debugger` permission makes Chrome show an **"Local Ops started debugging
  this browser"** infobar while a tab is emulated. It is the price of exact
  viewports; clicking **Cancel** on it detaches and the panel loses `LIVE`.
  Firefox and Safari builds have no `debugger` permission and no such banner.
- A tab can have only one debugger. With DevTools open, or on `chrome://` and
  the Web Store, applying shows a friendly message instead of a raw error.
- Real windows have a floor (about 400px in Chrome on macOS, a little more in
  Firefox, 500px on Windows), so Auto emulates small presets and Window mode is
  only ever approximate.
- Sizes are per tab and survive navigation. Closing the tab or window forgets
  it; reopening the popup on a tab that is still emulated shows `LIVE` again.

### AEM lane

The popup's third lane is the AEM Jump registry. It reads the URL of the tab
behind the popup (`activeTab`, granted by the toolbar click) and builds the same
rules AEM Jump shows. AEM Jump prints five groups: **Page** (7), **Developer
tools** (15), **Page management** (4), **Consoles** (8), **Components &
templates** (2). The board folds the last three into one **Consoles** head
(14 marks), because five heads and four group gaps want 518px of a 378px lane
column. The registry keeps its five groups — the fold lives in
`src/lib/aemLane.js` — so AEM Jump stays the source of truth and every link
keeps its rule and `aem:<id>` ref.

The group head carries the available/total count — `3/7` on an author root,
`6/7` on a traditional content page, `11/14` for the folded Consoles head —
green when every destination applies, amber when only some do. All 36 rules are
drawn; a destination the URL cannot satisfy stays in place dimmed, with the
reason on hover. A dimmed tile is not a `disabled` button: it keeps its place in
the tab order and announces why it cannot act, so a lane of dead destinations
never becomes a hole that drops keyboard focus into the footer. Each tile is the
destination's icon alone on the xs footprint, as in AEM Jump: the head names the
set, and the label, description and URL are in the tooltip. Four xs marks fill
one 1×1 tile, so at 800×600 the three heads fit one 350px column (358px tall)
where five heads needed two. A tile opens in Chrome with `chrome.tabs.create`,
so the same AEM login carries over.

The lane is never conditional: a tab that is not an AEM page still shows all
three heads, with only the page-agnostic actions (Disabled mode, A/B testing,
cache bust) enabled; on a `chrome://` tab or a URL Chrome withholds, every tile
stays dimmed. AEM Jump keeps its five groups and explains missing destinations
with counts; the board's heads do the same (`0/14` on Consoles). The rules,
guards and groups live in `src/lib/aem/`, copied from `aem-browser-ext`; re-copy
that folder when the registry there changes.

### Media previews

The popup's **Media** view scans the tab behind the popup and lists every image,
video, audio file, inline SVG and CSS background it draws. It is browser-side
only: the popup talks to the background worker, the worker injects the scanner
into the page, and the page answers with plain JSON descriptors. No server
route, no state, and it works with `npm run server` stopped.

The view splits like the device tester: rows on the left, a preview pane on the
right. The pane is deliberate — a preview card drawn on the page usually lands
behind the extension popup, so the popup carries the preview itself and the
page keeps only the pointer box.

- Hover a row to outline the element on the page and show it in the pane. The
  last hovered row stays in the pane so its buttons are reachable.
- Click a row to pin it in the pane and scroll the page to it. Offscreen rows
  carry an `offscreen` badge.
- Each row exposes **Copy URL** and **Open** actions; the pane adds **Copy
  path** and an **Assets** link on author hosts.
- The **All / Images / Video / Audio / BG** filter and the text filter narrow
  the list; identical icons collapse into one row with a `×n` count.
- AEM paths and renditions (`/content/dam/…`, `cq5dam.web.1280.1280.jpeg`) are
  shown for assets, with an Assets console link on author hosts only.
- Inline SVG rows expose the viewBox and **Copy SVG**; the clone strips page
  `style` first so `position: fixed` cannot offset the artwork.

The scanner still knows how to draw its shadow-DOM card (`card.js`) and does so
unless the caller passes `card: false`, which the popup always does now.

How the scanner reaches the page without a broad host permission:

- `manifest.json` declares the content script for `127.0.0.1` / `localhost`
  only. That match is not a host grant — those hosts are already in
  `host_permissions` for the local server — it exists so crxjs emits a loader
  at a stable path.
- The worker reads that path from `getManifest().content_scripts[0].js` and
  injects it with `scripting.executeScript` under the `activeTab` grant from
  the toolbar click. Tabs opened before an install or reload therefore work
  without a refresh.
- `web_accessible_resources` is broad (`assets/*`) so the loader's dynamic
  `import()` of the hashed chunk works on any page. That is a resource gate,
  not a permission: no install warning changes.

Limits worth knowing:

- `activeTab` covers the tab's own origin, so cross-origin iframes are not
  scanned. The worker retries with the main frame instead of failing the scan.
- `file://` pages need **Allow access to file URLs**; Chrome's own error text
  is shown when it is off.
- The scan is a full broadcast, repeated every 4 seconds while the view is
  open, and stops when the popup closes. Each scan is a fresh crawl, not a
  cache hit.
- `chrome://` pages, the Web Store and the PDF viewer cannot be scanned.
- Backgrounds are a bounded, best-effort scan (skips SVG internals and anything
  under 24px), so a hero drawn by a pseudo-element may not appear.

The crawler and descriptor builder live in `src/lib/media/`, copied from
`aem-browser-ext`; their tests run unchanged in Node. The worker is
`src/media/background.js` and is registered next to `registerDeviceWorker()`
so a cold worker still wakes for `media:*`.

## Hosted web apps at /pwa/

The server also hosts the web builds of two of the extensions as static files,
so one origin and one process serve all of them:

```bash
cd ../chrome-ext-ide       && npm run build:web   # /pwa/ide/
cd ../chrome-ext-favoritos && npm run build:web   # /pwa/favoritos/
```

Restart the server once after this change, then open
`http://127.0.0.1:23001/pwa/ide/` or `http://127.0.0.1:23001/pwa/favoritos/`
and install either from the address bar.

- `NOTATNIK_DIST` / `NOTATNIK_PREFIX` and `FAVORITOS_DIST` / `FAVORITOS_PREFIX`
  point at each build and mount; the defaults are the sibling repos and
  `/pwa/ide/`, `/pwa/favoritos/`.
- The mounts are read-only and, like the pairing page, need no token: a page's
  subresources cannot carry `?t=`. Every API route still requires the token.
- Files are read per request, so rebuilding either app needs no restart. The
  installed apps update themselves: the worker is checked on focus and every
  minute, then the page reloads onto the new build.
- Each app's IndexedDB belongs to this origin (`127.0.0.1:23001`), so its data
  is separate from the extension's and from a standalone copy on another port.
- To use the Local Ops proxy from notatnik, paste the pairing token into
  notatnik → Settings → Connections. Favoritos syncs through the same server and
  needs the same token under Settings → Server token: the extension is trusted
  by origin, a web page is not.

## Projects

**Projects** in the page head (`#projects`) lists the folders under your scan
roots and opens each one in the app you pick. The server scans; the extension
only renders and remembers your last choice per project.

The default scan is `~/codes`, three levels deep. A folder is a project when it
holds a **strong marker** — once found, the walk stops, so Maven modules and
`node_modules` never become their own rows. Strong markers also choose which
apps sort first:

| Marker | Detected as | Sorts first |
| --- | --- | --- |
| `.git` (dir or file, for worktrees) | Git | VS Code, Cursor, VSCodium |
| `.idea` | IntelliJ project | IntelliJ IDEA |
| `.vscode` | VS Code workspace settings | VS Code, Cursor, VSCodium |
| `package.json` | Node | VS Code, Cursor, VSCodium |
| `pom.xml` | Maven | IntelliJ IDEA |
| `build.gradle`, `build.gradle.kts` | Gradle | IntelliJ IDEA |
| `*.xcodeproj`, `*.xcworkspace` | Xcode | Xcode |
| `*.sln`, `*.csproj` | .NET | Rider |
| `Cargo.toml` · `go.mod` · `pyproject.toml` · `setup.py` · `composer.json` · `Gemfile` | toolchain | editors |

Weak markers (`.devcontainer`, `README.md`, `Makefile`, `Dockerfile`,
`docker-compose.yml`, `.nvmrc`, `requirements.txt`) never create a row on their
own; they add context and, for `.devcontainer`, nudge VS Code up. Ignored while
walking: `node_modules`, `dist`, `build`, `out`, `target`, `vendor`, `Pods`,
`DerivedData`, `venv`, `__pycache__`, `coverage`, and any dot-directory.

Each row shows the project name, relative path, branch, an orange dot for
uncommitted changes, strong-marker badges, and the age of the folder. The row
itself opens with the app you used last for that project (the first fit on the
first open); the icon buttons open a specific app. Every installed app is
visible, ordered fit-first, and apps that are not installed are greyed out in
the `⋯` menu with the reason. The menu also has **Copy path** and **Reveal in
Finder**. Search matches name, path, and branch; the root selector narrows to
one scan root, and **Markers** in the footer lists exactly which files start a
project and which only add context.

| App | How it is launched |
| --- | --- |
| VS Code / Cursor / VSCodium | the bundle's `code` / `cursor` / `codium` CLI with the folder |
| IntelliJ IDEA | the Toolbox `idea` script (or the app's `idea` binary) |
| Paseo | `Paseo --open-project <path>`; a second launch focuses the running app and opens the project |
| OpenChamber | `session.create` on its local control endpoint — an empty session for the folder, no prompt or agent |
| Terminal | `open -a Terminal <path>` |
| Finder | `open <path>` |
| Xcode / Rider | `open -a …`; reported unavailable until the bundle exists |

### Configuring roots, markers, and apps

Everything is declared in `~/.config/local-ops/projects.json`. The file is
optional — missing means the defaults above — and it is re-read on every scan,
so no restart is needed. Edit it in **Settings → Projects** (see
[Settings](#settings)), or write the file directly. Roots may be names or `~/…`
paths, and `includes` adds a folder that has no marker at all:

```json
{
  "roots": ["~/codes", { "path": "/Users/you/work", "label": "Work" }],
  "includes": ["~/codes/i/notes"],
  "depth": 3,
  "ignores": ["tmp-cache"],
  "markers": [
    { "id": "nx", "label": "Nx", "kind": "file", "name": "nx.json", "weight": 30,
      "openers": ["code-insiders"] }
  ],
  "openers": [
    { "id": "code-insiders", "label": "VS Code Insiders", "icon": "vscode",
      "color": "blue", "rank": 5,
      "detect": { "kind": "binary", "names": ["code-insiders"] },
      "args": ["{path}"] }
  ]
}
```

Entries merge by `id`: an entry with a known id overrides that default, a new id
appends, and `"disabled": true` removes one. The Settings editor writes exactly
this shape: untouched defaults are omitted, not copied. A marker needs `kind`
(`dir`, `file`, `glob`, or `any`), a `name` or `names` list, `strength`
(`strong` by default), and optional `weight` and `openers`. An opener needs
`detect` and either a `bin` plus `args` or a detected binary; `{path}` is the
only template value and is substituted as a single argv element.
`detect.kind` is `binary` (names and paths to probe), `bundle` (an `.app`
path), or `always`. Custom OpenChamber-style handlers are built in only; config
openers are spawn-based.

`ignores` is additive unless you write `"ignoreDefaults": false`, which replaces
the shipped list with yours. The editor does that only when you remove a shipped
entry, so an added folder name never silently drops `node_modules`.

### API and safety

`GET /api/projects` returns roots, markers, openers with availability, and
projects with their ranked openers. `POST /api/projects/open` takes
`{ projectId, openerId }` — never a path. The server looks the project up in its
own scan, resolves it again, and refuses anything that left its root, so a
tampered client cannot launch an app against `/etc`. Commands are spawned with
`shell: false`, one argv array per opener, and each open appends to
`~/Library/Logs/Local Ops/projects.log`.

`POST /api/links/open` takes `{ url, app }` for the popup's media tiles. Only
`http(s)` URLs and the four known app names (`Firefox`, `Safari`, `Google
Chrome`, `Opera`) are accepted, and the app and URL reach `open` as separate
argv elements — never a shell string.

`POST /api/fetch` is the compare picker's server-side text fetch, used for
intranet URLs and requests that need explicit headers:

```json
{
  "url": "https://internal.example/path",
  "method": "GET",
  "headers": { "Authorization": "Bearer …" },
  "body": null,
  "timeoutMs": 15000,
  "maxBytes": 2097152
}
```

It accepts only `http(s)`, follows redirects, returns the status, final URL,
content type, exposed headers, text and byte count, and caps responses at
5 MB / 60 s. Hop-by-hop headers are stripped. Responses with non-text content
types are rejected with `415`. Start the server with `npm run server` so Node
uses the system CA store (`--use-system-ca`), which is required for corporate
TLS roots on macOS.

Scans share a 5s cache (`?fresh=1` skips it), stop a root after 8s, and cap the
list at 1,000 projects. Symlinked directories are not followed. Git branch and
dirty state come from `git rev-parse` and `git status --porcelain
--untracked-files=no`, with a 2–3s timeout per repository.

The config file has its own endpoints, all token-guarded:

| Endpoint | Purpose |
| --- | --- |
| `GET /api/projects/config` | `{ path, label, exists, text, hash, source, parseError, form, defaults }`; missing file means defaults |
| `PUT /api/projects/config` | saves `{ config }` (form) or `{ text }` (raw); optional `ifHash`; `force` overwrites a stale file |
| `POST /api/projects/config/validate` | dry run of either shape; `{ errors, warnings }` |
| `DELETE /api/projects/config` | backs up, then removes the file |
| `POST /api/projects/pick-folder` | one native `osascript` folder chooser; `429` while one is open, `409` on cancel |

A save writes a temp file and renames it with mode `0600`, copies the previous
file to `projects.json.bak`, and clears the scan cache. A stale `ifHash` returns
`409` with the current view, so the editor can show the conflict instead of
overwriting an edit made elsewhere. Text saves keep what you typed, with
trailing whitespace trimmed and one newline added.

## Named stores

`/api/store/:name` is one small CRUD surface for JSON a tool wants to keep
current through the browser — Favoritos uses it for its bookmark database, so
the same file can back the extension, a second machine, or a hand edit.

| Endpoint | Purpose |
| --- | --- |
| `GET /api/ping` | `{ app: 'local-ops', version, stores }`; no token, for discovery |
| `GET /api/store` | `{ stores: [{ name, bytes, updatedAt, stamp }] }` |
| `GET /api/store/:name` | the document, plus `ETag` and `X-Store-Updated-At`; `404` when absent |
| `PUT /api/store/:name` | writes the JSON body; optional `If-Match` for a conditional write; `409` with the current stamp when it is stale |
| `DELETE /api/store/:name` | `204`; backs the file up first; `404` when absent |

Names are 1–41 lowercase letters, digits or dashes, and become
`~/.config/local-ops/store/<name>.json` — there is no path to traverse. The
stamp is a hash of the bytes, so it changes exactly when the content does;
`If-Match: *` means "only if it already exists". Writes are a temp file plus a
rename, mode `0600`, with the previous document kept as `<name>.json.bak`. The
body limit for this route is 8 MB; every other route keeps 64 KB.

An extension page needs no host permission to call this: the server answers the
`chrome-extension://` origin and the private-network preflight, and the token
is passed as `X-Token`. `ETag` and `X-Store-Updated-At` are exposed to
cross-origin readers so a client can send the stamp back.

An **extension caller is trusted without a token on every route**, which is what
lets the extension find the server by port and connect itself. The signal is
the `Origin` header, or — because Chrome omits `Origin` when the extension holds
a host permission for the URL, as the dashboard does — the
`X-Local-Ops-Client: extension` header on a request with no `Origin`. A web page
cannot send that header: it is not in `access-control-allow-headers`, so its
preflight fails. A localhost page, a headerless native request, and anything
with an ordinary `Origin` still need the token. The trade-off is explicit — any extension
installed in a browser on this machine can drive local-ops, not just the store.
Narrowing it means narrowing `isExtensionOrigin` (to one extension id, for
instance); pairing with the token does not, because the trust is the origin.

## Settings

**Settings** in the page head (`#settings`) is a short board: **Connection** and
**About** in one lane, the **Projects** editor in a second. The lanes sit side by
side from 1200px and stack below that.

- **Connection** shows the paired server URL. Paste the URL from the server log
  or `http://127.0.0.1:23001/`, or just the 48-character token, then **Save**;
  **Test** pings the server, and the bin forgets the token. A bare token always
  pairs with `127.0.0.1:23001`, so paste the full URL when the server runs on
  another port.
- **About** prints the version, the logs folder, and the guarantee that commands
  run as argv under your user, never through a shell.
- **Projects** edits the file described above. **Scan roots** and **One-off
  folders** accept a typed `~/…` path or the **Choose…** native picker; **Root**
  is walked `depth` levels, **Include** adds one exact folder. Ignored names are
  chips. The **Markers & apps** drawer edits shipped and custom entries, and the
  **JSON** drawer shows the raw file or the effective merged view, with
  **Check** before **Save**.

Entry rows are marked `default`, `override`, or `custom`. Editing a default saves
only that entry; resetting it drops the override; deleting it writes
`{ "id": …, "disabled": true }` so a later server update cannot bring it back
unasked. Unknown top-level keys in the file are preserved.

Edits validate against the server after a pause: depth range, duplicate paths
(after `realpath`), unique ids, marker kinds, references to unknown apps, and
argv shape, with warnings for folders that do not exist yet. **Save** writes the
diff against the defaults, **Revert** restores the draft from the server, and the
trash resets the file to defaults after a backup. Leaving Settings with unsaved
edits asks first.

## Monitor

**Monitor** in the page head opens `#monitor`: four category columns, each with
its metric card on top of its list — **Disk** over **Top disk usage**, **CPU**
over **Top CPU**, **Memory** over **Top memory**, and **Network** over
**Listening ports**. Each column reads top to bottom, so a card and its list
stay together at every breakpoint: four columns from `xl` (1408px) up, three per
row at `lg` (1200px), two at `md` (992px), and one below that. Every section
has its own refresh button, and **Refresh all** reloads all four sections. Kill
sends `SIGTERM`, then `SIGKILL` after 2s, for a port's process or a whole app
bundle (Chrome's helpers quit together).

- CPU usage comes from two `os.cpus()` samples, so a system refresh takes about
  900ms when the previous sample is stale. Load and uptime come from `os`.
- Memory is `vm_stat` (free + inactive + speculative = available) plus
  `sysctl vm.swapusage`; “used” is the macOS approximation, not an Activity
  Monitor clone.
- Disk is `df -kP` on `/System/Volumes/Data`, falling back to `/`.
- Top disk usage is `du -xk -d1 ~`: the largest ten folders directly under your
  home, with each folder's share of the home total. `-x` keeps the walk on the
  boot volume. A full scan takes tens of seconds on a large home, so it runs in
  the background and the panel polls until the result is ready; the previous
  scan stays visible meanwhile. The result is cached in
  `~/.config/local-ops/storage.json` for 10 minutes, and a refresh starts a new
  scan. Folders the process cannot read are skipped and counted in the
  footnote.
- Network is the default interface from `route`, with rates from `netstat -ibn`
  counter deltas.
- Top lists come from `ps -Ao pid=,rss=,pcpu=,comm=`, ranked by resident memory
  and by CPU. **Apps** sums an app's helpers under its bundle name (Chrome's
  forty renderers are one row); **Processes** shows individual pids. CPU is
  `ps`'s decaying average over about a minute, and `100%` means one core.
- Ports are `lsof -u $UID -iTCP -sTCP:LISTEN`, enriched with `ps` command lines
  and each process's working directory. **Dev** keeps known runtimes (node,
  vite, next, python, ruby, java, go, …) and anything whose working directory is
  under your home; **All** shows every listener. Rows offer **Open**
  (`http://localhost:PORT`), **Copy** (`localhost:PORT`), and **Kill**.
- Kill is refused, by the server rather than the UI, for pid 1, the Local Ops
  server and its parents, processes owned by another user, and system names such
  as `launchd` and `WindowServer`. Apps rows kill every pid the bundle owns.

Nothing is on a timer. Each section fetches once when the page mounts, again
when the tab becomes visible, and otherwise only when you press its refresh
button or **Refresh all**. `/api/monitor` returns all four sections; the
section routes (`/api/monitor/system`, `.../storage`, `.../processes`,
`.../ports`) return one. A 2s per-section cache collapses simultaneous requests,
while `?fresh=1` — what the buttons send — always does the work. For storage,
`?fresh=1` starts a new scan and returns the old result with `scanning: true`;
poll the route until `scanning` is false.

## Run the server at login (optional)

If you do not want a Terminal window open:

```bash
scripts/install-agent.sh            # LaunchAgent, starts at login
scripts/install-agent.sh --remove   # uninstall
```

The service still binds only to `127.0.0.1` and still needs the token. It does
not start or stop AEM on its own — nothing runs until you click.

## Adding your own buttons and forms

Everything the dashboard can do is declared in `server/actions.mjs`. There are
three kinds of entry, and every one takes a `category` — that string is what the
head's **Types** filter offers, so it is the only place to regroup the board.

**A one-shot job** (`npm run server` restarts pick it up):

```js
{
  id: 'etl-products',
  label: 'ETL · products',
  category: 'ETL',
  bin: '/Users/you/scripts/etl.sh',          // argv[0], absolute
  cwd: '/Users/you/scripts',
  timeoutMs: 30 * 60_000,
  params: [
    { name: 'env', type: 'select', options: ['dev', 'stage'], default: 'dev' },
    { name: 'date', type: 'date', required: true },
    { name: 'limit', type: 'number', default: 500, min: 1, max: 10_000 },
    { name: 'dryRun', label: 'Dry run', type: 'bool', default: true },
  ],
  args: (v) => [
    '--env', v.env,
    '--date', v.date,
    '--limit', String(v.limit),
    ...(v.dryRun ? ['--dry-run'] : []),
  ],
}
```

`args()` returns argv after the binary. Params are validated first (`select`
must be one of its options, `date` must be `YYYY-MM-DD`, `number` respects
min/max, `text` can take `pattern`/`maxLength`), and the result is spawned with
`shell: false`. No value is ever concatenated into a shell string, so a form
field cannot turn into a second command.

**A service** is the same file's `serviceActions`: label, `category`, port,
`readyUrl`, start/stop commands, and an error log. The two AEM entries assume the
SDK at `~/aem/sdk/{author,publish}`; set `AEM_SDK_DIR` to point elsewhere:

```bash
AEM_SDK_DIR=/path/to/sdk npm run server
```

Delete `demo-etl` once your real scripts are in — it only exists to show every
field type and to exercise the log stream.

**A launcher** is `launcherActions` in the same file: `label`, `category`,
`profile`, `flag`, the fixed `launch` argv, and a `pattern` that `pgrep -f` uses
to find the real browser process. `quitNote`/`relaunchNote` are the confirm
copy. The tile state comes from that process and its command line, so point
`pattern` at the main binary (anchored with `^`) rather than a helper process.

## How commands are run

- One job per action at a time; a second click gets `409` instead of two
  competing runs.
- Output is streamed over SSE, kept in a 1,000-line ring buffer, and also
  written to `~/Library/Logs/Local Ops/<job-id>.log`. Reloading the page
  reattaches to a running job instead of losing its output.
- Cancel sends `SIGTERM` to the process group, then `SIGKILL` after 5s.
- Auto-started AEM instances are detached: quitting the dashboard does **not**
  stop AEM. That is deliberate, since AEM takes a minute to come back.
- `stop` uses AEM's own shutdown so it can flush the repository; it can take
  ~30s. **Force stop** skips that flush and should be a last resort.

## Security model

- The server listens on `127.0.0.1` only.
- Every API call needs `X-Token` (or `?t=`), compared in constant time. The
  token lives in `~/.config/local-ops/config.json` with mode `0600`.
- `Host` is checked to be `127.0.0.1:23001` or `localhost:23001`, which blocks
  DNS-rebinding attacks from a web page you have open.
- CORS allows `chrome-extension://` origins and local dev servers only.
- The pairing page at `http://127.0.0.1:23001/` is served without a token so you
  can copy the URL, but only when the `Host` header is `127.0.0.1`/`localhost`,
  and it carries no CORS headers, so a web page cannot read the token from it.
- `/pwa/ide/` and `/pwa/favoritos/` serve the web builds as static files, also
  without a token: a page's subresources cannot carry `?t=`. They only read files
  from `NOTATNIK_DIST` / `FAVORITOS_DIST`, are GET/HEAD only, refuse paths
  outside those folders, and
  shares the same `Host` check as everything else. It is the app's own code, so
  there is nothing private in it, and every API route behind it still needs the
  token.
- Commands run with **your** user's permissions. Anything the server can run,
  the extension can run, so keep the token out of screenshots and shared logs.
- The `debugger` permission is used only while a device size is applied, on the
  one tab you picked. Reset, closing the tab, or losing the infobar detaches it;
  nothing is read from or written to the page.
- The `activeTab` permission is read once when the popup opens: it exposes the
  front tab's URL so the AEM lane can build its links, and lets the Media view's
  scanner read that one tab. No host permission is requested for the sites you
  browse.
- The `scripting` permission injects one scanner file into the tab behind the
  popup, only while the Media view asks for it. It reads the DOM to list media;
  it never fetches, writes to, or clicks on the page.
- The media content script is declared for `127.0.0.1` / `localhost` only, which
  are already in `host_permissions` for the local server. Every other page is
  served on demand under `activeTab`; installing Local Ops adds no new site
  warning. `web_accessible_resources` only lets that loader import its own
  chunks, and grants nothing.
- Rotate it with `npm run server -- --reset-token`, then re-pair.

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| Popup says "not paired" | Paste the URL again in Settings; the token changed if you reset it |
| Can't find the token | It is the pairing URL in the `npm run server` output, on `http://127.0.0.1:23001/`, or `token` in `~/.config/local-ops/config.json` |
| "No server at 127.0.0.1:23001" | `npm run server` is not running (or the port is set differently) |
| Start does nothing, `JAVA_HOME` errors | The quickstart's `java` lookup failed; the server prefixes `~/aem/tools/jdk-21.jdk/Contents/Home/bin` by default |
| "AEM SDK not found at …" | Set `AEM_SDK_DIR` when starting the server |
| Start stays on `starting` then `stuck` | Look at the error log in the service card; usually a port already taken or a corrupt repository |
| Stop times out | Give it ~2 minutes; else **Force stop** (risks an unflushed repository) |
| Wrong port | `PORT=23002 npm run server`, and update the connection URL |
| Device sizes says "The device service worker is not running" | Reload Local Ops on `chrome://extensions`, then reopen the popup |
| Device sizes says "DevTools is open for this tab" | Close DevTools for that tab, or pick another tab; only one debugger can attach |
| Device sizes says "Chrome does not allow resizing this page" | `chrome://` pages and the Web Store cannot be attached; use a normal `http(s)` tab |
| AEM tiles are all dimmed | The popup's tab is not an AEM author page; page-only destinations need one |
| Device sizes does nothing after an extension update | Reload the extension so Chrome grants the `debugger` permission, then reopen the popup |
| Media says "Local Ops cannot read this page" | The tab cannot be scripted (`chrome://`, Web Store, PDF) or file access is off for `file://` pages; the browser's own reason is under the yellow box |
| Media does nothing after an extension update | Reload Local Ops on `chrome://extensions`; the worker injects the scanner from the current manifest |
| Media list is empty on a page with images | Backgrounds are best-effort and shadow DOM is skipped; lazy `data-src` placeholders show the real target, flagged `lazy` |
| Logs | `~/Library/Logs/Local Ops/` — `*.launcher.log` for start scripts, `<job>.log` for jobs |

## Development

```bash
npm run dev     # Vite dev server; pages at http://localhost:5173/popup.html and /app.html
npm test        # server, parser, validation, layout, device tester and media tests
npm run build   # rebuild dist/ for the Chrome extension
npm run build:firefox   # dist-firefox/, see Firefox and Safari above
npm run build:safari    # dist-safari/, see Firefox and Safari above
```

There is also a standalone mock of the full app at `demo/metro.html` — no
build step, no server, mock data only. The language behind it — vocabulary,
geometry, tiers, footprints, tones, pan behavior, and how to adopt it — is in
[`docs/metro.md`](docs/metro.md); that document is the contract, and the mock is
its geometry proof. Open the mock directly (`open demo/metro.html`)
or through Vite at `/demo/metro.html`. It reproduces the page header (brand,
type filter, Home/Projects/Monitor/Jobs/Settings, host status and actions) and
a board that always fills the remaining viewport: 1×1 tiles step between 64 and
80px, rows come from the available height. The Compute lane holds two closed
groups, Control plane and Workers, so it normally spends two 4-unit columns
(three in a short window); the Browsers lane is unnamed, the Tools lane holds one
unnamed group, and the optional Projects lane carries a bare tile — the whole
lane/group model in one screen. Footprints downgrade only when the height
cannot hold them
(4×4 → 2×2 → 1×1). The board keeps its native scrollbar hidden: the next
column is always cut by a 10% peek (1.1 columns under 700px, 2.1 under 1024,
3.1 under 1680, 4.1 under 2400, 5.1 above), wheel/trackpad/arrow keys pan, and
edge fades mark the hidden side. A 3px thumb fades in while the board scrolls
and out again, sitting in the bottom padding so it costs no row. The lab's
drawer, events, live and footprint areas use thin scrollbars that only ink
while scrolling. The unit steps down from the comfortable size only when the
tier's whole-lane floor plus peek would not fit; the auto lane gap is 0.5u
under 1200px and 1u above.

The **Lab** button (or Settings) opens a drawer with the computed geometry
(target vs visible columns), unit auto/manual, lane gap (auto, 0.5×/1×/1.5×),
group heads, live tiles, the footprint sheet, tokens, and an event log. "Stress
actions" lengthens the Tools group so a group's own continuation column can be
watched at any viewport size. Deep links capture a state, for example
`?theme=light&unit=88&heads=quiet&lanegap=0.5&stress=3&projects=off`.

In dev the pages run as ordinary web pages (no `chrome.*`), so they show the
pairing form. The server accepts any `localhost`/`127.0.0.1` origin for that
reason; the token is still required.
