# Favoritos

A bookmark manager for Chrome that uses **tags instead of folders**. Local-first:
the store is IndexedDB in your own browser, there is no account and no cloud.
Every profile shares one copy through the sibling `local-ops` service on
`127.0.0.1:23001`.

Folders force one home per bookmark. Tags do not: a link can be `work:jira` and
`read:css` at the same time and appears in both groups, because that is the
truth. The board is organised by what a link *is*, not by where it was filed.

Manifest V3, plain JavaScript, React for the page, Vite through
`@crxjs/vite-plugin`.

## What works today

- **Right-click to save.** On a page or a link: `Favoritos` → `Add page to
  Favoritos` / `Add link to Favoritos`. The badge reports the save. No content
  script, no bookmark import, no host permissions.
- **Save the tab you are on.** The popup's head carries the site's favicon as a
  button: click it to save the page behind the popup, then click the check it
  turns into to remove it. Only the popup has the button, since a full tab is
  the board itself.
- **Jump to a ticket or a pull request.** The row above All links resolves what
  you paste: `117636` opens `WEBEXP-117636` while the chip says Jira; pick a
  repo on the chip and `103` opens that repo's pull request instead. `#103`,
  `WEBEXP-117636`, `norton-da#103`, `org/repo` and a full URL are always
  explicit, and the other reading of a bare number stays one ArrowDown away.
  The same text works from the address bar as `fj 117636`. Nothing is fetched:
  every jump is a URL built from the site, project and org in Settings → Jump.
- **A Frequent rail.** Pin saved links to named groups from a link's `⋯` menu;
  their 20px favicons then sit in one scrollable row under the jump bar, with a
  sticky label per group. Hover shows the name and URL, and the offset is
  remembered across popup closes. Groups are made and ordered in Settings →
  Frequent.
- **One copy on this machine.** The `local-ops` service keeps `favoritos` as a
  named JSON document on disk (`~/.config/local-ops/store/favoritos.json`), and
  every browser profile reads that same copy. The board finds the service on
  `127.0.0.1:23001` by itself — the store routes accept an extension origin, so
  there is nothing to paste. On open, and every few seconds while the board is
  visible, it reads the server copy, merges it with this database (each side's
  new links, tags and deletions land in the other, three-way against the last
  synced state) and writes back whatever the server does not have yet. A field
  changed on both sides is settled by the server's copy. Settings shows the
  server line and a **Sync now** button; losing the server only means this
  browser keeps its own copy until it answers again.
- **All links** at `board.html` — the landing view, and what the toolbar opens.
  One flat list, one row per link, three lines to a row: the name, the URL, then
  the tags with the visits and the date it was added. Search runs over the name,
  URL, description and tags; a type filter and a tag filter (grouped by type,
  with `Untagged`) combine; the sort is newest, oldest, name, URL or visits.
  Click a row to open the link and its visit count updates in place. A link with
  three tags is still one row. The row's mark is the site's own favicon, served
  by Chrome from its cache (`favicon` permission, no icon bytes in the store);
  a page with no icon keeps its two-letter tile. The name is renamed in place
  from the row's `⋯` menu, which also holds `Delete link`, with an undo toast
  that stays until dismissed. The tag line is a control: a chip's × takes that
  tag off, and `+` opens a panel of the tags this link can wear — the same
  grouped choices as the tag sheet, with a composer for a new one.
- **Types & tags** at `board.html?view=types` — the Metro board
  (`docs/metro.md`) with lanes, type groups and tag marks, panned sideways, in
  light, dark or by the sun. The head's two tabs switch views, and the address
  keeps the choice, so a reload or the **Open full page** link lands on the same
  one.
- **The action popup.** The toolbar button opens the same page as the regular
  action popup, 800×600 — the largest panel Chrome allows — so it stays out of
  the tab strip; it lands on All links, and its head reaches Types & tags. The
  popup pins `u80`, so a tile is the size it is on the home board and two full
  lanes fill the 764px available; its head drops the subtitle at this width and
  its foot holds the counts and the **Open full page** link.
- **A tag's table.** Click a tag mark and its links open in a searchable table:
  name, URL, visits and the date it was added. Click a header to sort by that
  column, then again to reverse the order; click a row to open the link, or tick
  rows and press `Tag…`. The sheet groups every tag by type; a tag some of the
  selection has reads as mixed, and pressing it applies to all of them. A tag
  that every selected link has is removed on the second press. Tags and types
  can be created inside the sheet, so a fresh store never has to visit Settings
  first. This table is where bulk tagging lives; the board itself has no select
  mode.
- **Settings** behind the gear: five lanes — tags, types, archived, jump and
  frequent — with the board's lane shell but a form and rows instead of tiles.
  Above them, the server line names the local-ops copy this browser is looking
  at, says whether it is answering, and offers **Sync now**.
  Create a type and
  rename it, move it up or down, delete it even while it holds tags; create a
  tag, move it inside its type, archive it, or delete it with the same three
  link choices; restore an archived tag. Each type also carries a mark: the icon
  button on its row opens a searchable picker over Tabler's icons, and the chosen
  one replaces the dot in front of the type's group head. The picker opens on a
  curated 110 (`typeIcons.js`) and, on the first search, loads the full outline
  set — 5,636 icons from `@tabler/icons`, searched by name, category and aliases
  (`launch` finds the rocket). That catalog is a generated, lazily imported
  chunk, so it costs nothing until used; the board's own chrome stays as inline
  paths. The page picks every change up as soon as it is made. The Jump lane is
  the bar's switchboard: the Jira site and project, the GitHub org, and the repo
  list the chip offers. The Frequent lane makes the groups: rename, reorder and
  delete them, and open a group to unpin or reorder its links. Pins themselves
  are added with the `Pin to` section in a link's `⋯` menu.
- **The model** below the page: types, tags, bookmarks, merges, validation,
  search, a versioned document and an IndexedDB adapter. It is complete and
  tested.

A saved link waits in **Untagged** until it has a tag:
All links lists it as `untagged`, and the `untagged` tile on the Types & tags
board opens its table. Renaming, retyping, merging and deleting an existing tag from the table
header is still to come; Settings handles archive and restore today.

## Tags and tag types

A **type** is a namespace and a **tag** is one label inside it. Together they
make the key a bookmark stores:

```
work:jira        read:llm-papers        tools:design
 ↑     ↑
type  label
```

- The type key is immutable (`work`), because it prefixes every tag key forever.
  Its display name, icon, colour token and sort order can change freely.
- The label is a lowercase slug. `LLM Papers` becomes `llm-papers`.
- `(type, label)` is unique among live tags. Creating an existing tag returns
  the existing one instead of a duplicate.
- A tag has a **sort order** inside its type. Settings moves it up or down, and
  the board, the picker and Settings all read that order. A tag written before
  the field existed reads as order `0` and falls back to label order.
- **Archiving** a tag hides it from the board and pickers; links keep resolving,
  and a link with no other visible tag falls into Untagged. Archived tags are
  not deleted data.
- **Merging** is the only way to combine two tags. It rewrites every link and
  every redirect in one revision, takes a source disposition (keep, archive or
  delete), and can be undone once.
- **Deleting** a tag is a choice, not a refusal: remove it from its links, move
  those links to another tag (a merge), or delete the links with it. Deleting a
  type does the same for every tag under it, then removes the type itself.
  Renaming or retyping into an existing key is a merge, not an error.
- Redirects resolve up to three hops, so a merged tag can itself be merged.

A type with no tags is legal. It simply has no group: **groups are what links
exist, not what could exist.**

## All links

The landing view is a list, not a canvas: one row per live link, and the tags
are a line inside the row rather than a column, which keeps every row readable
at the popup's 800px and on a narrow tab.

- **The row** is a button carrying the name (monogram and domain when the title
  is empty) and the URL, then a line below it with its `type:label` tags and the
  visits and added date. The tags are controls of their own, so the button stops
  above them: a link with three tags is still one row, not three.
- **Renaming** is in the row's menu: the name becomes a field in place and the
  row keeps its metrics. Enter or a click away saves, Escape puts the old name
  back, and an unchanged name writes nothing. An empty field is not a refusal —
  the row falls back to the monogram and the domain, the name a link saved
  without a title already shows.
- **The tags line is editable in place**: the × on a chip takes that tag off
  the link, and **+** opens a panel with the same grouped choices the tag sheet
  shows, checked when the link has them. Toggling writes at once, and the
  panel's composer creates a tag and applies it in one step. Only the visible
  chip changes: tags the board is not showing, an archived one for instance,
  stay on the record.
- **Search** reads the name, URL, description and tags, so `jira` finds the
  links tagged `work:jira` as well as the ones whose URL contains it.
- **The filters** are a type select and a tag select; the tag select is grouped
  by type and offers `Untagged` for links no visible tag claims. They combine,
  and changing the type drops a tag from another type. **Clear** appears once
  anything is set.
- **Sort** is one select: added newest (the default) or oldest, name A–Z or Z–A,
  URL A–Z or Z–A, visits most or fewest. The order is the tag table's, via the
  shared `rowComparator`, so both views always agree on what "newest" means.
- **A click** opens the link and records the visit, and the row's count changes
  in place. Bulk tagging stays in the tag table and Settings, so this view has
  no checkboxes and no selection bar.
- A link whose only tags are archived reads as `untagged` and stays listed; a
  tag with no live link is not offered in the filter.

The rows and the filter/sort pass live in `allLinks.js`, pure and tested, the
same way `tagLinks.js` is: the page already holds the records, so a keystroke
never waits on the store.

**The jump bar** above the toolbar is the fast path out of the list: one field
for a ticket number, a pull request number or a repo name. The chip in front is
the only mode — `Jira` reads a bare number as a ticket, a repo reads it as that
repo's pull request — and both readings are listed, so Enter takes the first
and ArrowDown the other. A repo row offers `Open` and `PRs`; `#103` forces a
pull request and `repo#` its pull list. The last five jumps wait under the
field, `⌘K` / `Ctrl+K` puts the caret there, and `fj` in the address bar runs
the same resolver with the saved mode. The resolver is `jump.js`, pure and
tested: a paste is turned into a candidate list, never into a request.

**The Frequent rail** sits between the jump bar and the toolbar: one row of
named groups, each a sticky label over 20px favicons. All groups share the rail,
so more pins are a scroll away rather than another row. Hover or focus a tile
for its name and URL; a click opens the bookmark through the same path as a row,
so the visit still counts. `⋯` on any link has a `Pin to` section with one
toggle per group and `Manage groups…`; the rail's gear opens the same Settings
lane. The rail's offset is written after it settles (and on page hide) and
restored before paint, so a closed popup reopens where it was. Groups and pins
live in `favoritos:prefs` per browser; the bookmarks they point at still sync.

## The board

The page head is 72px: brand, `Favoritos`, `n links · m tags`, the **All links**
and **Types & tags** tabs, a types filter on the board view, a state dot with
`local · rev N`, refresh, theme and settings. It collapses by width the way
`docs/metro.md` §3 says; it never scrolls or overlaps the board. All links hides
the head's type filter because its own toolbar owns one; the tabs stay on both
views.

- **lanes** are layout columns, not types. The groups are split left to right
  across the coverage tier's floor plus one peek lane, as evenly as whole groups
  allow: four groups over three lanes reads 2 · 1 · 1. The first lane gets the
  extra group.
- **groups** are types with at least one visible tag; the head shows the type
  name and `n tags · m links`. Untagged comes first, only when something is in
  it, and holds the links no visible tag claims.
- **tiles** are tags, always at `xs`: a two-letter mark with the full key in the
  tooltip and accessible name. Clicking opens the tag's table. A tag with no
  live link makes no tile, and its type makes no group.
- **the table** is the link surface. It has name, URL, visits and added date,
  a search box over name/URL/description, four sortable headers, and a checkbox
  column with select-all. The header's `Tag…` opens the same sheet the board
  used to, and every write lands on the selected rows.
- **panning**: no native scrollbar. The wheel pans sideways, `←`/`→` jump lane
  starts, `Home`/`End` go to the ends, edge fades mark the sides with more
  content, and a 3px thumb appears while panning.

Geometry is one unit: `u = clamp(64, round(min(vw/16, vh/11)/8)*8, 80)`,
stepping down only, never below 64, until the coverage tier's floor plus a peek
fits the pan. The action popup pins a manual `u80` instead, so a tile is the
size it is on the home board and two 350px lanes fill the 764px it has. The
engine lives in `src/ui/board/engine.js` with the doc's worked numbers as tests.

The theme action is a four-way choice: **Light**, **Dark**, **System** and
**Sunrise / sunset**. System is the default and keeps following the OS monitor
after you pick it, so the setting is never a one-way door. Sunrise / sunset is
for an OS that never changes on its own: it is light between the two crossings
and dark otherwise, re-checked every minute.

Those crossings are computed, not fetched: the browser knows its timezone, and
`solar.js` turns the zone's reference city into sunrise and sunset with the
sunrise equation. The tests pin Berlin, Sydney and New York against the
almanac. No location permission, no network, no prompt; a zone outside the table
falls back to the equator at the zone's own meridian, a plain 06:00 to 18:00
day. The choice is stored under `favoritos:prefs` in `chrome.storage.local`; the
boot script paints the OS theme first so a dark window never flashes light while
that preference loads.

## Develop

```bash
npm install     # .npmrc sets legacy-peer-deps=true, see below
npm run dev     # Vite + HMR; the page renders at /board.html (?view=types for the board)
npm run watch   # rebuild dist/ on change; the loaded extension stays self-contained
npm run build   # dist/, loadable unpacked (runs `npm run catalog` first)
npm run catalog # regenerate the Tabler icon catalog from @tabler/icons
npm run test:model  # model, adapters, platform, board engine
npm test            # the Jira report engine (still used by the CLI)
npm run test:cli    # the CLI
npm run zip         # build + release/favoritos-<version>.zip
npm run build:web   # dist-web/, the installable web app
npm run serve:web   # http://localhost:32002/pwa/favoritos/ (standalone)
```

On the dev server there is no `chrome.runtime`, so the page runs against a
memory store with a small seed (`?empty` for the other state) and preferences
fall back to `localStorage`. The seed and the memory adapter are compiled out of
the extension build.

Load `dist/` via **chrome://extensions → Developer mode → Load unpacked**.
Permissions are `contextMenus`, `tabs`, `storage` and `favicon`; there is no
host permission and no content script. The toolbar action suggests `⌘⇧Y`
(`Ctrl+Shift+Y`), rebindable at `chrome://extensions/shortcuts`, and the
address bar reserves `fj` for the jump resolver (`fj 117636`, `fj #103`,
`fj norton-da#103`). Neither adds a permission. The `favicon` permission buys the
`_favicon` URL that Chrome serves site icons from — it adds no warning because
`tabs` is already requested.

`npm run dev` rewrites `dist/` into a server-backed build: its
`service-worker-loader.js` imports from `http://localhost:5173`, so the moment
the Vite server stops, Chrome shows **“Service worker registration failed.
Status code: 3”** and the extension is dead until you rebuild. Run
`npm run build` (or `npm run watch`) and press **Reload** on the extension to
get a standalone `dist/` again; use the dev server when you want HMR in a
browser tab, not while the unpacked extension is the thing you are testing.

`.npmrc` disables peer resolution because `@vitejs/plugin-react` declares
optional Babel and React Compiler peers that npm 11 resolves to conflicting
majors. Neither transform is used here.

## Web app (PWA)

The board also runs as an installed web app. It is served by the Local Ops
server next to notatnik, so one origin hosts both:

```bash
npm run build:web   # dist-web/, base /pwa/favoritos/
# then, in ../local-ops
npm run server      # http://127.0.0.1:23001/pwa/favoritos/
```

Open that URL and install it from the address bar. The path comes from
`pwa-base.js`, shared by the build and the server; `PWA_BASE=/` moves it to an
origin root. The service worker precaches the board and updates itself on focus
or within a minute: the page reloads onto the new build.

What changes without the extension:

- **Saving.** There is no right-click menu and no popup, so the head carries a
  **+** button: URL, optional title, and tags as `type:label`
  (`work:jira, read:css`). Missing tags are created under an existing type;
  an unknown type is reported. `?add=<url>&title=<title>` opens the form
  prefilled, which is what the manifest's share target uses (Chrome on Android
  and ChromeOS; desktop Chrome is unreliable). `?text=` from the share sheet is
  parsed for the first http(s) URL.
- **Search from the address bar.** There is no `fj` omnibox keyword. Add a
  browser search shortcut pointing at
  `http://127.0.0.1:23001/pwa/favoritos/?q=%s` instead; `?q=` fills the search
  box.
- **Icons.** `/_favicon/` does not exist on a web page, so `faviconFor()`
  returns null and rows use their monogram.
- **Sync needs a token.** The extension is trusted by origin; a web page is not.
  Paste the local-ops token (from the pairing page) into Settings → Server
  token. Without it the board still works, but it only reads the server copy and
  cannot push, and Settings says so.

The standalone `serve:web` / `preview:web` scripts serve the same folder from
port 32002 if you want it without local-ops; that origin has its own storage.

## Layout

```
src/api/            the model: pure functions over a store
  client.js         composition root — store + clock -> services
  types.js tags.js bookmarks.js
  migration.js      merge plans, apply, undo
  document.js       export/import a versioned document
  validate.js model.js search.js merge.js write.js
  core/             keys, slugs, urls, hashes, time, ids, stable compare
src/db/             store adapters
  store.js          namespaces, indexes, contract
  memory.js indexeddb.js
  contract.js       the suite both adapters must pass
src/ui/board/       the page
  main.jsx App.jsx Board.jsx Head.jsx AllLinks.jsx
  JumpBar.jsx jump.js    one field for a ticket, a PR or a repo
  PinsStrip.jsx pins.js  one rail of grouped Frequent favicons
  Favicon.jsx            Chrome's cached icon, or the monogram
  Settings.jsx TagSheet.jsx TagLinks.jsx
  engine.js model.js      pure: geometry, packing; document -> groups and lanes
  allLinks.js tagLinks.js pure: rows, filters, search and sort for both views
  settings.js picker.js   pure: type/tag rows; choices and a batch plan
  theme.js solar.js       pure: theme resolution; sunrise and sunset
  board.css icons.jsx seed.js
src/platform/       Chrome-facing glue
  worker.js         MV3 entry: the save menu and the omnibox
  context-menu.js current-page.js feedback.js
  omnibox.js        `fj` in the address bar, through jump.js
  open-link.js prefs.js
src/lib/jira/       the report engine, still used by the CLI
cli/                PAT-driven companion (a separate, shipped tool)
schema/             bookmark-store-1.0.0.json
docs/metro.md       the board language contract
demo/metro.html     its reference implementation
```

### Three tiers, one direction

- `api` is pure: no DOM, no `chrome.*`, no IndexedDB, no clocks. It is tested in
  Node and guarded by `src/api/purity.test.js`.
- `db` is an adapter over a map-like store. The same contract suite runs against
  the memory and IndexedDB adapters.
- `ui` reads through `createApi` and never touches the store. React is confined
  to the board; the engine and the lane model are plain modules with tests.

A bookmark is stored by URL hash, so saving the same page twice is the same
bookmark. Tags are stored as full keys on every bookmark, and a tag rename
rewrites all of them in one revision — there is no time when a link points at a
key nobody can resolve.

### The document

`schema/bookmark-store-1.0.0.json` is the exported form:

```json
{
  "schema_version": "1.0.0",
  "revision": 19,
  "updated_at": "2026-12-17T09:00:00.000Z",
  "types":    { "work": { "key": "work", "name": "Work", … } },
  "tags":     { "0190…": { "type_key": "work", "label": "jira", … } },
  "bookmarks": { "0191…": { "url": "https://…", "tag_keys": ["work:jira"], … } }
}
```

Every write bumps `revision` once, inside one transaction. Deletes are
tombstones (`deleted_at`) so a merge can be undone.

## Legacy: the Jira Capacity CLI

Before Favoritos this repository was a Jira capacity-reporting popup. That popup
is gone — the report engine behind it was not thrown away, because `cli/` ships
it as a standalone tool and imports `src/lib/jira/*` directly.

```bash
npm run cli:build           # release/jira-capacity.mjs (single file)
npm run cli:zip             # reproducible zip for the Confluence page
./release/jira-capacity.mjs setup      # Jira URL + PAT, verified before writing
./release/jira-capacity.mjs report --profile <name> [--sprint S] [--copy|--out F]
./release/jira-capacity.mjs comments --profile <name> …
```

It is PAT-driven: `JIRA_PAT`/`CONFLUENCE_PAT`, then `~/.config/jira-capacity/
config.json` (0600), then the macOS Keychain. `setup` calls `/rest/api/2/myself`
before writing anything, so a wrong host or expired token fails immediately.
Profiles are the same JSON documents `cli/` and the old popup shared; `--save`
persists a sprint, `--copy` puts a formatted table on the clipboard and
`--out report.xls` writes the same table as an Excel-openable file.

The command set (`setup`, `auth`, `profiles`, `sprints`, `fields`, `people`,
`projects`, `report`, `comments`), the publication rules for Jira and
Confluence attachments, and the agent playbook in `skill/SKILL.md` are
documented in the CLI's own `--help` and in the source under `cli/`. Nothing in
`cli/` reads the Favoritos store.

The toolbar icon is still the old Jira artwork (`public/icons/icon.svg`,
`npm run icons`); a Favoritos icon is out of scope for this slice.

## Tests

```bash
npm run test:model   # api + db + platform + ui, Node only
npm test             # src/lib (report engine)
npm run test:cli     # cli adapter, store, args
```

The board's engine tests pin the doc's numbers — 1440×900 is `u80` with 8 rows,
800×600 is `u64` with 6 in a tab and a pinned `u80` with 4 in the popup, the
tier edges are exact, auto steps down and never below 64, and a wrapped group
continues in a new column. Board-model tests cover the lane split, Untagged,
archived tags, merge redirects and duplicates; the list's tests cover one row
per link, the tag line, the type/tag search and filters, and all four sort keys
with their tie-breaks. Golden CRUD and merge scenarios live in
`src/api/scenarios/`.
