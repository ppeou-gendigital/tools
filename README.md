# notatnik

A local-first text IDE that lives in a Chrome tab. Edit files on disk, browse a
folder, compare two versions side by side, format with Prettier, and minify
JavaScript, CSS, JSON, HTML, XML and SVG — without uploading anything.

notatnik has **no popup**. The toolbar button and `Ctrl/⌘+Shift+E` open or focus
the full-page editor; everything else (settings, search, dialogs) is inside the
page.

## Features

### Files
- Open files with the File System Access picker, drag-and-drop, or the `<input>`
  fallback. Folders can be dropped too.
- Open a folder as a workspace: lazy file tree, create/rename/delete, refresh,
  ignore list for `node_modules`, `.git`, `dist`, caches and hidden files.
- Save, Save As, Save a copy; dirty markers; save all.
- Clear unsaved indicators: a dot in the tab’s close slot, dots in the tree and
  open-files list, a marker in the title bar, and an `Unsaved` status pill.
- A welcome/home view that does not close your tabs: click the notatnik wordmark,
  use View → Welcome page, or press `Alt+H`. `Back to <file>` or any tab returns.
- Optional autosave to disk for files opened with write access: off, after idle
  (1.5 s by default), or on focus loss. Autosave pauses itself on conflicts or
  permission failures instead of overwriting anything.
- External-change detection when the window regains focus, with reload/keep
  choices, plus a conflict prompt before overwriting a file changed on disk.
- Open remote files by URL. GitHub and GitLab `blob` links are rewritten to raw
  addresses. Remote access is requested per origin, not at install time.
- Clipboard as a comparison source; recent files; session restore with unsaved
  buffers.

### Editing
- CodeMirror 6 editor with lazy language grammars: JS/TS/JSX/TSX, JSON/JSONC,
  HTML, CSS/SCSS/Less, Markdown, YAML, XML/SVG, SQL, Python, Go, Rust, Java,
  C/C++, PHP, shell, Dockerfile, TOML and more.
- Find/replace with regex/case/whole-word, go-to-line, folding, bracket matching,
  multi-cursor, rectangular selection, word completion, selection-match
  highlighting.
- Clicking an empty bracket or quote pair (`{}`, `[]`, `()`, `""`) puts the
  caret between the delimiters, so the two-glyph target does not need
  pixel-perfect aiming.
- Word wrap, tab size, tabs/spaces, font size/family, line height, dark/light/
  system themes, plus a **sunrise / sunset** theme that switches at the sun's
  rise and set for a location you pick (geolocation button or manual
  coordinates). The solar calculation is local — no network, no timezone
  lookup — and it falls back to the system theme until a location is set.
- Choose any language from the status bar, even for an untitled buffer; the
  grammar and syntax highlighting switch immediately. **Format as…** lets you
  pick a Prettier parser first, and Save As proposes the matching extension.
- Encoding detection and writing: UTF-8, UTF-8 BOM, UTF-16 LE/BE (with or
  without BOM), Windows-1252. EOL detection/conversion: LF, CRLF, CR (mixed
  endings are normalised with a warning). Buffers stay LF in memory; the chosen
  EOL is applied on save.
- Large-file guard and configurable format/minify limit.

### Find in files
- Search a workspace (or the open buffers when no folder is open): case, whole
  word, regex, include/exclude globs.
- Skips ignored folders, binaries and files above the size limit; cancellable
  with live progress and a result cap.
- Click a result to open the file and select the match.

### Compare
- Compare open files, workspace files, clipboard, browser tabs, URLs and DevTools
  network responses.
- **Multiple Compare tabs** sit alongside file tabs. Switching to a file hides
  the comparison but does not close it; Compare tabs survive reloads with their
  snapshots and options.
- Tabs and pane headers label URL sources by **host and path**, not the page
  title, so stage and production pages that share a `<title>` stay
  distinguishable. Hover for the full URL, redirect target, status, content type
  and fetch mode.
- Workspace files are shown as `folder/relative/path` in file tab tooltips, the
  title bar, the status bar, the picker and compare panes, so a file at the
  folder root is not just its bare name. Hover explains when a file was opened
  outside a folder and Chrome cannot expose its disk path.
- Two sources use the editable side-by-side merge view. Three or four use an
  aligned, read-only view with a selectable reference column, line numbers,
  missing-line gaps, synced vertical scrolling, change navigation, inline word
  highlights and “Open as file”.
- **Formatted** mode prettifies JS/JSON/CSS/HTML/XML/Markdown/YAML before diffing;
  **Raw** restores the editable merge behaviour.
- URL sources show HTTP status, content type, final URL and fetched time, with
  **Refresh** for URL, tab and open-file sources.
- Fetch modes: **Browser**, **open tab** (rendered HTML or page fetch with the
  tab's session), and **Local Ops proxy** for intranet hosts.
- Per-source **Request options** support method, headers, body and **Paste cURL**
  (Copy as cURL from the DevTools Network panel).
- A **notatnik DevTools panel** can send 2–4 real network responses into a new
  comparison with their response bodies. The native Network context menu itself
  cannot be extended by Chrome extensions.
- A page context menu, **Send page to notatnik compare**, captures the current
  page as a comparison source.
- Ignore whitespace and ignore case compare a normalised copy but map highlights
  back to the real documents.
- “Compare with formatted” shows Prettier output against the current buffer.

### Compare URLs
- A **URL compare tab** puts two to four link strings side by side, compared
  against a starred reference column. Nothing is fetched: buylinks are audited
  by diffing the parameters, so `Compare → Compare URLs…` (or `⌘/Ctrl+Alt+K`)
  opens the same tab family as file comparisons and survives reloads.
- The URL is split by hand, not through `new URL()`, so percent-encoding,
  duplicate keys (`sku=1&sku=2`), empty values (`q=`), flags (`?debug`) and
  malformed escapes stay visible instead of being normalised away.
- Address components — scheme, user info, host, port, path, fragment — get a
  character-level highlight; fragment query strings (`#/cart?sku=1`) are
  compared as a second parameter table.
- Parameter table with a union of keys and per-row status: **changed**,
  **case**, **only in ref**, **not in ref** and **order**. A reordered query is
  one `order` badge, not a wall of changes; keys that differ only by case
  (`UTM_Source` vs `utm_source`) pair up instead of appearing as unrelated rows;
  rows whose values differ in three columns are marked with their distinct
  count.
- Toggles: sort by key, ignore order, ignore case, decode escapes, and an
  ignore list (`utm_*`, `gclid`, …). Copy any column's sorted URL, or
  shift-click for only the parameters that differ from the reference.
- Works identically in the extension and the installed web app: it is pure
  string comparison with no network access.

### Format
- Prettier 3 standalone in a Web Worker: JS/TS/JSX/TSX, JSON/JSON5, CSS/SCSS/
  Less, HTML/Vue, Markdown/MDX, YAML, GraphQL, XML/SVG.
- Reads the nearest `.prettierrc` / `.prettierrc.json|json5|yaml|yml`,
  `package.json#prettier`, and `.editorconfig` (indent, EOL, final newline,
  trailing whitespace, max line length) from the workspace.
- JavaScript Prettier configs are detected but not executed — extension pages
  forbid `eval` — and the UI explains why.
- Formatting is a single undo step and can be previewed as a diff.

### Minify
- JavaScript: Terser (browser build). TypeScript sources are refused with a
  clear message; compile first.
- CSS: csso. JSON/JSONC: parse and compact. SVG: SVGO.
- HTML and XML: conservative minifiers that remove indentation and comments
  while preserving raw-text elements, CDATA and conditional comments.
- Reports bytes before/after and is undoable.

### Text tools
Sort/unique/reverse/join lines, trim trailing whitespace, remove blank lines,
line numbers, tabs ↔ spaces, case conversion, JSON pretty/sort/escape, Base64,
URL encode/decode, duplicate lines, document statistics, SHA-256 to clipboard.

## Install (unpacked)

```bash
npm install
npm run build
```

Open `chrome://extensions`, enable **Developer mode**, choose **Load unpacked**
and select the `dist` folder. Click the notatnik icon (or press
`Ctrl/⌘+Shift+E`) to open the editor tab.

Requires Chrome 116+ (Chromium-based browsers with the File System Access API
work too). The File System Access API is not available in Firefox or Safari.

## Web app (PWA)

The same page can be installed as a standalone app, without the extension. It
is local-first too: no account, no cloud.

The intended host is the **Local Ops server**, which serves the build as static
files under `/pwa/ide/`:

```bash
npm run build:web                # dist-web/, base /pwa/ide/
# then, in ../local-ops
npm run server                   # http://127.0.0.1:23001/pwa/ide/
```

Open `http://127.0.0.1:23001/pwa/ide/`, choose **Install** in the address bar
(or `⋮ → Cast, save and share → Install page as app`), and it opens in its own
window with an offline cache. Local Ops mounts whatever `NOTATNIK_DIST` points
at, defaulting to this repo's `dist-web/`, and reads it per request — rebuilding
here needs no local-ops restart.

A standalone fallback server is included for working without local-ops:

```bash
npm run serve:web                # http://localhost:32001/pwa/ide/
```

It is a dependency-free static server (`scripts/serve-web.mjs`, Node's `http`):
hashed `assets/` are sent `immutable`, while `index.html`, `sw.js` and
`manifest.webmanifest` are `no-cache` so a new build is picked up. `preview:web`
serves the same folder through `vite preview` on the same port.

The path comes from `pwa-base.js` (default `/pwa/ide/`), shared by the build and
both servers so the asset URLs, the manifest `start_url`/`scope` and the service
worker scope agree. `PWA_BASE` overrides it, for example `PWA_BASE=/` to mount at
an origin root:

```bash
PWA_BASE=/ npm run build:web
PWA_BASE=/ npm run serve:web
```

- **A build has one base at a time.** Assets are absolute, so the same `dist-web`
  cannot serve two paths at once; rebuild to move it.
- **The origin decides storage.** `127.0.0.1:23001` under local-ops,
  `localhost:32001` for the standalone server, and the extension are three
  separate installs with separate IndexedDB. Pick one host per install (`localhost`
  and `127.0.0.1` are different origins) and keep it.
- Changing only the path keeps the origin and its workspaces, but moves the
  service worker scope, so remove an older install before switching paths. The
  standalone server answers `/sw.js` with a self-unregistering worker to clear a
  stale root-scope cache; local-ops never registers one, so the mount needs no
  such shim.
- Serving over plain HTTP is fine on loopback: it is a secure context, so the
  service worker and File System Access work. A LAN address would need HTTPS.
- From the local-ops mount the app can use the Local Ops proxy same-origin, but
  `/api/fetch` still wants the token: paste the pairing token into
  **Settings → Connections**. The extension asks for host permissions instead.
- nginx is not needed for any of this. It only pays off for TLS on a LAN
  hostname or several sites behind one proxy.
- The service worker precaches every chunk, the format/minify worker and the
  icons, so Format, Minify and Compare work offline. **Updates are automatic**:
  `sw.js` is checked on load, on focus, on reconnect and every minute; when a
  new worker is waiting, the page flushes buffers to IndexedDB and reloads onto
  the new version. The worker is registered with
  `updateViaCache: 'none'`, and `sw.js` is served `no-cache`, so an update is
  never missed to an HTTP cache.
- `navigator.storage.persist()` replaces the extension's `unlimitedStorage`
  claim; the browser can still evict storage if the site is unused for a long
  time.
- Differences from the extension: no browser-tab capture, no DevTools panel, no
  page context menu, no `⌘/Ctrl+Shift+E` global shortcut, and no per-origin host
  permissions. Remote URL and compare fetches are subject to CORS; use the Local
  Ops proxy for anything the browser blocks. File System Access still works in
  Chrome and Edge; Firefox and Safari fall back to import and download.
- The PWA and the extension are separate installs with separate storage.

## Development

```bash
npm run dev        # Vite server for the page (chrome APIs fall back gracefully)
npm run dev:web    # Vite server for the web build (no service worker)
npm run watch      # rebuild the extension on change
npm test           # node --test for lib/ and db/
npm run build      # production extension in dist/
npm run build:web  # production web app in dist-web/
npm run serve:web  # standalone static server at http://localhost:32001/pwa/ide/
npm run preview:web # same folder through vite preview, same port
npm run icons      # regenerate PNG icons (extension + web) from public/icons/icon.svg (macOS, Chrome + sips)
npm run zip        # build + release/notatnik-<version>.zip
```

On the dev server, preferences use `localStorage` instead of
`chrome.storage.local`, optional host permissions are skipped (normal CORS
applies), and the before-unload warning is disabled. The built extension and the
installed web app have the real storage, permissions and before-unload warning.

## Keyboard shortcuts

| Keys | Action |
| --- | --- |
| `⌘/Ctrl+S` | Save |
| `⌘/Ctrl+Shift+S` | Save as |
| `⌘/Ctrl+O` | Open file |
| `⌘/Ctrl+Shift+O` | Open folder |
| `⌘/Ctrl+P` | Go to file |
| `⌘/Ctrl+Shift+P` | Command palette |
| `⌘/Ctrl+F` | Find / replace |
| `⌘/Ctrl+G` | Go to line |
| `⌘/Ctrl+Shift+F` | Find in files |
| `Shift+Alt+F` | Format document |
| `⌘/Ctrl+Alt+D` | Compare files |
| `⌘/Ctrl+Alt+K` | Compare URLs |
| `Alt+W` | Close tab |
| `Alt+1…9` | Switch tab |
| `Alt+N` | New file |
| `Alt+Z` | Toggle word wrap |
| `Alt+H` | Welcome page |
| `⌘/Ctrl+,` | Settings |

Chrome owns `⌘W`, `⌘T`, `⌘N`, `⌘Shift+T/N` and `Ctrl+Tab`; an extension tab
cannot reliably override them, so notatnik uses alternatives.

## Permissions and privacy

The installed web app requests no browser permissions at all; the list below is
the extension's.

- `storage`, `unlimitedStorage`: preferences, document buffers and compare
  snapshots in IndexedDB.
- `tabs`, `scripting`, `activeTab`: list open pages, read a selected tab, and
  capture a page from the context menu.
- `contextMenus`: the “Send page to notatnik compare” page action.
- `devtools_page`: the notatnik panel in Chrome DevTools.
- Optional `host_permissions`: requested only when you open a URL or read a tab,
  for that origin. No install-time access to browsing data.
- Local Ops access is limited to the configured localhost origin and is used only
  for sources explicitly set to **Local Ops proxy**.
- Request headers are stored with compare snapshots. Treat Authorization/Cookie
  headers as sensitive; they never leave the machine except in the request you
  asked notatnik to make.
- No account, telemetry, cloud backend or upload. Network calls are the URLs you
  explicitly open and the Local Ops proxy you choose.
- File handles are stored in IndexedDB. Chrome may require a one-click
  “Reconnect” grant after a restart; handles never leave the machine.

## Local Ops proxy

The companion Local Ops server (`http://127.0.0.1:23001`) exposes
`POST /api/fetch` for sources that Chrome cannot reach, typically intranet
hosts. Configure it under **Settings → Connections**; the extension asks once
for access to the localhost origin. The server runs the fetch on your machine
and returns text plus status and headers. It is never used for a source unless
you select **Local Ops proxy**. Start it with `npm run server` from the
`local-ops` project so Node uses the system CA store.

## Architecture

```
src/
  ui/ide/            page shell, editor host, views and dialogs
    components/      tabs, sidebar, tree, status bar, palette, diff, preview
    editor/          CodeMirror setup, theme, lazy grammars
    tools/           worker client
    pwa.js           service worker registration (web build only)
  platform/          File System Access, remote fetch, prefs, workspace scan,
                     Prettier config discovery, action service worker
  workers/           format/minify Web Worker (Prettier, Terser, csso, SVGO)
  lib/               pure logic: paths, globs, encoding/EOL, text transforms,
                     diff mapping, editorconfig, prettier options, search,
                     URL parsing and URL comparison
  db/                IndexedDB store
scripts/             icon generation, release zip
index.html           web entry (ide.html is the extension entry)
pwa-base.js          shared mount path for the web build and its server
vite.config.web.js   PWA build: no CRX plugin, Workbox, dist-web/
```

- Documents are the source of truth in React state; each tab keeps a CodeMirror
  `EditorState` so undo history and folds survive switching.
- Buffers, handles, workspaces and the session live in IndexedDB; prefs live in
  `chrome.storage.local` (or `localStorage` in the web build).
- The extension's action service worker uses `chrome.runtime.getContexts` to
  focus an existing notatnik tab without asking for the `tabs` permission.
- The web build adds a Workbox service worker (`sw.js`) that precaches the whole
  bundle, including the format/minify worker, so the installed app opens
  offline.
- Formatting/minification never runs on the UI thread.
- URL compare is a compare tab with `kind: 'urls'`: it stores the two strings
  and options, reuses compare-tab persistence and session restore, and renders
  `UrlDiffView` instead of the CodeMirror merge views. `lib/urlparts.js` keeps
  the raw bytes; `lib/urlcompare.js` produces the rows.

## Known limits

- File System Access is Chromium-only; Firefox/Safari users get read-only import
  and download fallbacks.
- JavaScript/TypeScript Prettier configs are not executed. JSON/YAML configs and
  `.editorconfig` are supported.
- Replace-in-files is not implemented yet; find-in-files is read-only.
- Minifying TypeScript source is not supported (Terser cannot parse it).
- Very large files (>5 MB by default) are editable but formatting, comparison
  and search are limited to keep the tab responsive. Multi-compare is capped at
  10,000 lines / 2 MB per source and six open Compare tabs.
- Opening a tab requires per-origin access and the `tabs`/`scripting`
  permissions. Chrome-reserved pages cannot be read.
- Chrome cannot extend the DevTools Network right-click menu. Use the notatnik
  DevTools panel or **Copy as cURL → Paste cURL**.
- The File System Access API does not expose absolute disk paths. For files
  opened outside a folder notatnik can only show the file name; open the folder
  to get folder-qualified paths.
- Local Ops is required only for intranet/proxied URLs; it must be running and
  reachable from `127.0.0.1:23001` (or the configured URL).
- The installed web app has no tab capture, DevTools panel, page context menu or
  global shortcut, and its fetches are subject to CORS. Changing the port it is
  served on creates a new origin with empty storage.
- URL compare compares URL strings, not page content. It does not follow
  redirects or resolve relative URLs against a base.
- No terminal, Git integration, LSP or cloud sync.

## License

Private project.
