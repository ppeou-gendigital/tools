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
- Compare any two sources: open file, workspace file, clipboard, URL.
- Side-by-side diff with per-chunk revert controls, previous/next change,
  collapse-unchanged, whole-side “Take left/right”, and apply to buffers.
- Compare **up to four sources** in one aligned, read-only view. Choose any column
  as the reference; the others are compared against it. Line numbers, missing-line
  gaps, synced vertical scrolling, reference selection, ignore whitespace/case,
  change navigation and “Open as file” are included.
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

- `storage`, `unlimitedStorage`: preferences and document buffers (IndexedDB).
- Optional `host_permissions`: requested only when you open a URL, for that
  origin. No install-time access to browsing data.
- No account, telemetry, network calls other than the URLs you explicitly open.
- File handles are stored in IndexedDB. Chrome may require a one-click
  “Reconnect” grant after a restart; handles never leave the machine.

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
  and search are limited to keep the tab responsive.
- No terminal, Git integration, LSP or cloud sync.

## License

Private project.
