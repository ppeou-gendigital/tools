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
  system themes.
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

## Development

```bash
npm run dev        # Vite server for the page (chrome APIs fall back gracefully)
npm run watch      # rebuild the extension on change
npm test           # node --test for lib/ and db/
npm run build      # production extension in dist/
npm run icons      # regenerate PNG icons from public/icons/icon.svg (macOS, Chrome + sips)
npm run zip        # build + release/notatnik-<version>.zip
```

On the dev server, preferences use `localStorage` instead of
`chrome.storage.local`, optional host permissions are skipped (normal CORS
applies), and the before-unload warning is disabled. The built extension has the
real storage, permissions and service worker.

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
| `Alt+W` | Close tab |
| `Alt+1…9` | Switch tab |
| `Alt+N` | New file |
| `Alt+H` | Welcome page |
| `⌘/Ctrl+,` | Settings |

Chrome owns `⌘W`, `⌘T`, `⌘N`, `⌘Shift+T/N` and `Ctrl+Tab`; an extension tab
cannot reliably override them, so notatnik uses alternatives.

## Permissions and privacy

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
  platform/          File System Access, remote fetch, prefs, workspace scan,
                     Prettier config discovery, action service worker
  workers/           format/minify Web Worker (Prettier, Terser, csso, SVGO)
  lib/               pure logic: paths, globs, encoding/EOL, text transforms,
                     diff mapping, editorconfig, prettier options, search
  db/                IndexedDB store
scripts/             icon generation, release zip
```

- Documents are the source of truth in React state; each tab keeps a CodeMirror
  `EditorState` so undo history and folds survive switching.
- Buffers, handles, workspaces and the session live in IndexedDB; prefs live in
  `chrome.storage.local`.
- The service worker uses `chrome.runtime.getContexts` to focus an existing
  notatnik tab without asking for the `tabs` permission.
- Formatting/minification never runs on the UI thread.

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
- No terminal, Git integration, LSP or cloud sync.

## License

Private project.
