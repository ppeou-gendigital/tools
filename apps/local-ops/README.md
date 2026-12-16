# Local Ops

A Chrome extension that puts buttons for this Mac on your toolbar: start, stop,
and restart the local AEM Author/Publish instances, launch debug browsers, run
maintenance scripts, open project folders in your editor, and watch system
health and listening ports.

The extension never runs a command itself. A small Node service listens on
`127.0.0.1:7681`, keeps a token, and does the process work. Browsers cannot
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
│ server/  ·  127.0.0.1:7681      │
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
npm run icons     # writes public/icons/*.png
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
   `http://127.0.0.1:7681/?t=4db0…1865`. The same URL is on
   `http://127.0.0.1:7681/` in a normal tab, with a **Copy connection URL**
   button; the token on its own is in `~/.config/local-ops/config.json`.
4. Click the extension icon → **Advanced options** → **Settings** → paste the
   URL (or just the 48-character hex token) → **Save**. The extension remembers
   it and sends it as `X-Token` from then on; the `?t=` form is only the
   one-time pairing carrier.

After that the popup is an 800×600 board in the dashboard's own clothes: the
same 72px head with the brand mark and subtitle on the left and the host dot,
address, refresh and theme on the right, the same canvas and the same tiles.
Under the head sits one unnamed lane holding one closed group, **Quick
actions**: a 2×2 **nc-ew-active** door that opens that project in Paseo, then
three 1×1 tiles — **AEM Author** (`Ae`, `RESTART`) and the **Chrome Dev** and
**Opera** debug browsers. The 2×2 leads, so the block is two rows with one empty
corner; the four tiles still read as one pinned set. The popup uses the board's
geometry, packing and type at 80px — the same unit the home board tops out at,
so a tile is the same size in both views. Every tile keeps the same fields: an
icon top-left, a name bottom-left, a verb top-right, and a state light
bottom-right; larger faces add the state word and figure, a 4×2 adds a content
line. Each keeps its state fill (green running, amber for a browser without its
flags, neutral stopped). The board starts at the top left like home and pans
once more lanes are added; the head and footer stay put. The pinned set lives
in `src/lib/popupTiles.js`.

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
on 4-unit lanes, kept in one row like the Start screen. The unit is 64–80px with
rows coming from the available height: it steps down 4px at a time only when a
tier's whole-lane floor would otherwise be cut, never up. Tiers guarantee 1, 2,
3, 4, or 5 whole columns plus a 10% peek (1.1 at 390px up to 5.1 above 2400px).
Units, lane gap and group-head style are Board settings, saved with the other
preferences. The board pans sideways while the page head stays put: the
trackpad's natural scroll, a vertical wheel, or the arrow/Home/End keys. The
surface never pans by dragging — a press belongs to the tile under it, so a
click is always a click. Edge fades mark the hidden side, and a 3px thumb fades
in while the board moves and out again; it sits in the pan's bottom padding, so
it costs no row. Scrollbars elsewhere in the app are thin and only ink while
scrolling. The auto lane gap is 0.5u under 1200px and 1u above.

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

## Settings

**Settings** in the page head (`#settings`) is a short board: **Connection** and
**About** in one lane, the **Projects** editor in a second. The lanes sit side by
side from 1200px and stack below that.

- **Connection** shows the paired server URL. Paste the URL from the server log
  or `http://127.0.0.1:7681/`, or just the 48-character token, then **Save**;
  **Test** pings the server, and the bin forgets the token. A bare token always
  pairs with `127.0.0.1:7681`, so paste the full URL when the server runs on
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

**Monitor** in the page head opens `#monitor`: CPU, memory, disk, and network
cards, then the **Top disk usage**, **Top CPU**, **Top memory**, and
**Listening ports** panels. They share one row from `xl` (1408px) up, three per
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
- `Host` is checked to be `127.0.0.1:7681` or `localhost:7681`, which blocks
  DNS-rebinding attacks from a web page you have open.
- CORS allows `chrome-extension://` origins and local dev servers only.
- The pairing page at `http://127.0.0.1:7681/` is served without a token so you
  can copy the URL, but only when the `Host` header is `127.0.0.1`/`localhost`,
  and it carries no CORS headers, so a web page cannot read the token from it.
- Commands run with **your** user's permissions. Anything the server can run,
  the extension can run, so keep the token out of screenshots and shared logs.
- Rotate it with `npm run server -- --reset-token`, then re-pair.

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| Popup says "not paired" | Paste the URL again in Settings; the token changed if you reset it |
| Can't find the token | It is the pairing URL in the `npm run server` output, on `http://127.0.0.1:7681/`, or `token` in `~/.config/local-ops/config.json` |
| "No server at 127.0.0.1:7681" | `npm run server` is not running (or the port is set differently) |
| Start does nothing, `JAVA_HOME` errors | The quickstart's `java` lookup failed; the server prefixes `~/aem/tools/jdk-21.jdk/Contents/Home/bin` by default |
| "AEM SDK not found at …" | Set `AEM_SDK_DIR` when starting the server |
| Start stays on `starting` then `stuck` | Look at the error log in the service card; usually a port already taken or a corrupt repository |
| Stop times out | Give it ~2 minutes; else **Force stop** (risks an unflushed repository) |
| Wrong port | `PORT=7682 npm run server`, and update the connection URL |
| Logs | `~/Library/Logs/Local Ops/` — `*.launcher.log` for start scripts, `<job>.log` for jobs |

## Development

```bash
npm run dev     # Vite dev server; pages at http://localhost:5173/popup.html and /app.html
npm test        # parser, validation, and UI helper tests
npm run build   # rebuild dist/ for the extension
```

There is also a standalone mock of the full app at `demo/metro.html` — no
build step, no server, mock data only. The settled design behind it —
vocabulary, geometry, tiers, footprints, states, pan behavior, and the lab —
is in [`docs/metro.md`](docs/metro.md). Open it directly (`open demo/metro.html`)
or through Vite at `/demo/metro.html`. It reproduces the page header (brand,
type filter, Home/Projects/Monitor/Jobs/Settings, host status and actions) and
a board that always fills the remaining viewport: 1×1 tiles step between 64 and
80px, rows come from the available height. The AEM lane holds two closed groups,
Author and Publish, so it normally spends two 4-unit columns (three in a short
window); the Browsers lane is unnamed, the Tools lane holds one unnamed group,
and the optional Projects lane carries a bare tile — the whole lane/group model
in one screen. Footprints downgrade only when the height cannot hold them
(4×4 → 2×2 → 1×1). The board keeps its native scrollbar hidden: the next
column is always cut by a 10% peek (1.1 columns under 700px, 2.1 under 1024,
3.1 under 1680, 4.1 under 2400, 5.1 above), wheel/trackpad/arrow keys pan, and edge
fades mark the hidden side. A 3px thumb fades in while the board scrolls and
out again, sitting in the bottom padding so it costs no row. The lab's drawer,
events, live and footprint areas use thin scrollbars that only ink while
scrolling. The unit steps down from the comfortable size only when the tier's
whole-lane floor plus peek would not fit; the auto lane gap is 0.5u under 1200px
and 1u above.

The **Lab** button (or Settings) opens a drawer with the computed geometry
(target vs visible columns), unit auto/manual, lane gap (auto, 0.5×/1×/1.5×),
group heads, live tiles, the footprint sheet, tokens, and an event log. "Stress
actions" lengthens the Tools group so a group's own continuation column can be
watched at any viewport size. Deep links capture a state, for example
`?theme=light&unit=88&heads=quiet&lanegap=0.5&stress=3&projects=off`.

In dev the pages run as ordinary web pages (no `chrome.*`), so they show the
pairing form. The server accepts any `localhost`/`127.0.0.1` origin for that
reason; the token is still required.
