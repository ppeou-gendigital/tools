# Metro board — design spec

The tile language of Local Ops, settled as a full app page: a 72px page head, a
board that fills the rest of the viewport, user-defined lanes of closed groups,
4-unit columns, 8.1 footprints, state fills, and a lab drawer for the geometry.

The reference implementation is the standalone mock:

```
demo/metro.html
```

No build step, no server, mock data only. Open it directly or through Vite at
`/demo/metro.html`. This document is the contract; the mock is the proof and
`src/` follows it. Where the two disagree, that is a bug — see
[Port status](#port-status).

---

## 1. Vocabulary

The words below are canonical. Use them in prose, comments, commit messages, and
class names. The "never" column is not pedantry: the old synonyms each hid a
different meaning, which is how lane/column/group drifted.

| Term | What it is | Never say |
| --- | --- | --- |
| **Metro** | the visual language: flat square tiles, one accent, quiet chrome | "Metro style", "Windows theme" |
| **page** | the whole app surface, one viewport, no page scroll | screen, shell |
| **page head** | the 72px chrome: brand, types filter, nav, host chip, actions | header, navbar, toolbar |
| **board** | everything under the page head that holds the pan and job strip | dashboard, canvas, surface, grid |
| **pan** | the horizontal viewport over the lanes; you *pan* it | scroller, strip, track |
| **pan thumb** | the 3px position bar, inked only while panning | rail, scrollbar, slider |
| **edge fade** | the 26px gradient marking a pannable side | shadow, mask |
| **lane** | a user-defined track of the board: a 4-unit column that holds one or more closed groups and bare tiles, in authored order, with an optional name | column, strip, section, tile group |
| **column** | one 4-unit grid inside a lane; a lane opens another column when its items no longer fit | lane, page, stack |
| **row** | one unit of height; the row budget is `maxRows` | line |
| **tile** | one clickable Metro rectangle | card, button, widget, magnet |
| **face** | one printed side of a flipping tile | side, panel |
| **group** | a closed block of tiles authored inside a lane; nothing outside it may sit inside its block; optional name | widget, card, board |
| **fragment** | one column's slice of a group; a group too tall for one column continues in the next | part, chunk |
| **group head** | dot · title · port/aside · kebab above a named group's tiles | header, title bar |
| **bare tile** | a tile placed directly in a lane, outside any group | loose tile, orphan |
| **layout file** | `server/layout.json`: the authored lanes, groups, and tile refs | config, manifest, layout config |
| **kebab** | the ⋯ menu in a group head | dots, overflow, menu icon |
| **lab** | the right drawer of controls and specimens | playground, devtools, settings |
| **types filter** | the "All types" pill in the page head | category select, dropdown |

Measurement and state words:

| Term | What it is | Never say |
| --- | --- | --- |
| **unit (`u`)** | edge of a 1×1 tile; 64–80px, stepped by 4 | cell, scale, zoom |
| **tile gap** | space between tiles and between columns; `u/8` | gutter, margin |
| **lane gap** | space between lanes; ½u or 1u auto, ½/1/1½× manual | column gap |
| **lane width** | `4u + 3 tile gaps` — one column, not the whole lane | group width |
| **footprint** | 1×1 small · 2×2 medium · 4×2 wide · 4×4 large | shape, size class, span |
| **peek** | the deliberate 10% sliver of the next lane | cut, sliver, overflow |
| **floor** | whole 4-unit columns a tier guarantees: 1 · 2 · 3 · 4 · 5 | target |
| **target** | floor + peek, counted in columns: 1.1 · 2.1 · 3.1 · 4.1 · 5.1 | floor |
| **visible** | columns actually on screen, fractional at the right edge | coverage |
| **density step-down** | the auto unit dropping 4px at a time to save the floor | shrink, scale |
| **tone** | the fill role a tile wears | color, state |
| **state** | the observed condition: up · starting · down · stopping · stuck | tone |
| **job strip** | the bar under the board while a job runs | toast, banner, status bar |

Retired: `widget` · `card` · `shape` · `size class` · `span` · `gutter` (for
layout; it survives only for scrollbar gutters) · `rail` · `scrollbar` on the
board · `slider` · `slide`/`swipe` for the board · `surface` · `canvas` ·
`playground` · `Home heads` · `tile group`. Code may keep `data-size` and
`fitSize()`; prose says footprint.

Casing: source strings stay sentence case ("Stop", "Chrome Dev"); the CSS
uppercases tile labels and full group titles. Quiet heads opt out. The page
chrome is sentence case.

---

## 2. Anatomy

```
page
├─ page head            72px: brand · types filter · nav · host · actions
├─ board                fills the rest of the viewport
│  ├─ pan               horizontal viewport (edge fades + pan thumb)
│  │  └─ lane           authored track, optional name on the line above
│  │     └─ column      a 4-unit grid, row budget tall
│  │        └─ fragment one group's slice, head (when named) over its tiles
│  │           └─ tile  footprint 1×1 · 2×2 · 4×2 · 4×4
│  └─ job strip         spinner · label · elapsed, only while a job runs
└─ lab                  right drawer: Geometry · Theme · Unit · Footprints ·
                        Live · Sample · Tokens · Events
```

A **lane** is what the user authors: a column of closed groups and bare tiles
with an optional name. A **group** is a block inside that lane whose tiles never
mix with anything outside it. A **column** is a 4-unit slice of the lane; when
the items no longer fit, the lane opens another one and continues to the right.
So a lane may hold several groups, and a group may need more than one column —
but a group never spans two lanes, and a lane never loses an item to a
neighbour.

---

## 3. Page head

Fixed 72px, `padding: 0 20px`, `gap: 18px`, panel background, one bottom border.
It never scrolls and never wraps.

| Slot | Spec |
| --- | --- |
| brand mark | 44px square, 12px radius, accent fill, white glyph, accent-tinted shadow |
| title / subtitle | 17px/700 tracking −0.015em; 12px dim, truncating |
| types filter | 34px tall, 8px radius, field fill; select with a custom chevron |
| nav | Home · Projects · Monitor · Jobs · Settings, 34px tall, 8px radius; current = accent fill, white |
| host chip | 8px dot + `127.0.0.1:7681` in 11.5px mono, dim |
| actions | refresh, monitor, theme, in 32px square icon buttons |

Collapse order, so the head never overflows:

| Condition | What goes |
| --- | --- |
| width ≤ 1180 | subtitle |
| width ≤ 980 | nav labels (icons remain) |
| width ≤ 780 | types filter |
| width ≤ 640 | host chip; padding drops to 14px |
| width ≤ 520 | nav entirely |
| height ≤ 560 | head to 56px, mark 32px, title 15px |

The host dot is the overall state: red if any service is stuck, yellow while
anything starts or stops, green when all are up, blue when some are up, gray
when none are.

---

## 4. Geometry

All sizes derive from one unit, so tiles keep their proportions at every
viewport. Nothing measures the group's own container.

### 4.1 Unit

```
comfortable = clamp(64, round(min(vw/16, vh/11) / 8) * 8, 80)
```

64 at small viewports, capped at 80 on large ones, always a multiple of 8. In
auto mode the unit starts there and **steps down only**, 4px at a time, while
the tier's floor plus peek would not fit:

```
n · laneWidth + n · laneGap + 0.1 · laneWidth  ≤  available
```

`n` lane gaps, not `n − 1`: the peek lives in the gap after the last whole lane,
so the next lane needs its own leading gap as well. It never steps up, so a
wider window does not make tiles bigger than the comfortable size. A manual
unit overrides all of this and may cut the floor.

### 4.2 Gaps

```
tile gap  = round(u / 8)          → 8px at u64, 9px at u72, 10px at u80
lane gap  = round(u × ratio)      → 32px at u64 below 1200px
lane width = 4u + 3 · tile gap    → 280px at u64, 315px at u72, 350px at u80
```

Auto lane-gap ratio:

| Viewport width | Ratio | At u64 |
| --- | --- | --- |
| < 1200 | 0.5u | 32px |
| ≥ 1200 | 1u | 64px |

Manual values: ½×, 1×, 1½×. Manual wins over the floor; auto never does.

### 4.3 Rows

The row budget comes from the height left after the page head, the pan's
padding, and the optional lane name line:

```
headH    = 0.345u
laneHead = 0.3u when any lane is named, else 0
height   = max(pan.clientHeight − 36 − laneHead, u)   (36px: job strip + fades)
maxRows  = max(1, floor((height − headH + tileGap) / (u + tileGap)))
```

A column is exactly `maxRows` rows tall: `maxRows · u + (maxRows − 1) · gap`.
Once any group on the board is named, its head line is charged against the
budget too, so a group and its head still fit inside one column.

### 4.4 Coverage tiers

| Viewport width | Floor | Peek | Target | Auto lane gap |
| --- | --- | --- | --- | --- |
| < 700 | 1 | 0.1 | 1.1 | 0.5u |
| 700–1023 | 2 | 0.1 | 2.1 | 0.5u |
| 1024–1199 | 3 | 0.1 | 3.1 | 0.5u |
| 1200–1679 | 3 | 0.1 | 3.1 | 1u |
| 1680–2399 | 4 | 0.1 | 4.1 | 1u |
| ≥ 2400 | 5 | 0.1 | 5.1 | 1u |

The peek exists so the next column is always visibly cut: the board advertises
that it pans without a scrollbar. Coverage is counted in **4-unit columns**,
not groups: a lane that continued into a second column contributes two, so a
wrapped group spends two of the tier's columns.

Before render, the engine estimates coverage from uniform lane widths, which is
what lets it choose the unit:

```
available = scroller.clientWidth − 4      (2px focus bleed on each side)
laneStep  = laneWidth + laneGap
whole     = floor((available + laneGap) / laneStep)
part      = clamp((available − whole · laneStep) / laneWidth, 0, 1)
estimate  = whole + part
```

`part` interpolates only within the next lane, so a wide window estimates
`3.33`, never `4.0` from leftover space. After render, `visible` is measured
from the DOM — for every 4-unit column, the fraction of its width inside the
pan, capped at 1. On a single-column board the two agree; with a wrapped lane
the measured value comes out slightly higher, because a column gap (`u/8`) is
smaller than a lane gap (½u or 1u).

Worked example, 800×600: `u64`, `gap8`, `laneGap32`, `laneWidth280`,
`available 792 → whole 2, part 0.60, estimate 2.60`; measured 2.68 with the
demo's three-column AEM lane; `maxRows 6`.

---

## 5. Lanes, columns, packing

### Composition

The board is authored, not derived. `server/layout.json` lists lanes in order;
each lane lists its items in order, and an item is either a group or a bare
tile. The server resolves each tile ref into a descriptor and the client renders
exactly that — it never invents a lane, reorders a group, or moves a tile between
groups.

- A **lane** is one authored track: an optional `name`, then its items. The user
  decides how many lanes there are and what each one holds.
- A **group** is a closed block: `{ name?, tiles[] }`. Nothing outside the group
  may sit inside its block, and its tiles are packed together in authored order.
  A lane may hold several groups, and a group may be unnamed.
- A **bare tile** is an item with `tiles` but no group around it. It packs like
  an unnamed group: no head, and the ordinary ½u gap still separates it from the
  next item.
- Names are optional everywhere. The board reserves one name line above the
  lanes as soon as *any* lane is named, so every lane's first row starts at the
  same height; unnamed lanes print nothing there. A group head is printed only
  for a named group, but once the board prints any group head, every fragment
  reserves that line too, so tiles stay on one baseline across lanes.

### Columns and continuity

- A lane's first column is exactly one lane width (`4u + 3 tile gaps`).
  Continuations add one lane width plus one **tile gap** each, so the lane reads
  as one object. Lanes separate by the larger lane gap.
- A lane opens the next column when the next item — head and tiles — no longer
  fits under what is already stacked; the new column starts at row 1.
- A group too tall for one column continues into the next column, always opening
  a fresh column so nothing else lands between its own fragments. Its head is
  repeated at the top of every continuation **when it is named**.
- Groups stack with a **group gap** of `½u`. Two groups never share a column
  unless the second one fits whole under the first, below the group gap.
- Packing is first-fit: rows top to bottom, x left to right, whole footprints
  only. Tiles are never split, reordered, or overlapped.
- Footprint fallback, decided before packing and only for height:

| Footprint | Row budget | Becomes |
| --- | --- | --- |
| 4×4 large | ≥ 4 | 4×4 |
| 4×4 large | 2–3 | 2×2 |
| 4×4 large | 1 | 1×1 |
| 4×2 wide | ≥ 2 | 4×2 |
| 4×2 wide | 1 | 1×1 |
| 2×2 medium | ≥ 2 | 2×2 |
| 2×2 medium | 1 | 1×1 |
| 1×1 small | any | 1×1 |

The fallback reacts to the row budget only. Panning never changes a footprint,
which is what keeps the board from shuffling under the pointer.

Continuation columns count toward coverage, so a lane that wraps spends two of
the tier's columns. In the shipped layout the AEM lane holds two groups (Author,
Publish); at 1440×900 Author fills one column and Publish cannot fit under it, so
the lane reads as two columns. That is the model working, not a layout bug.

### Group heads

| Style | Looks |
| --- | --- |
| **full** (default) | state dot, `0.14u` uppercase title, port/aside right-aligned in `0.115u` mono, kebab |
| **quiet** | no dot, no port; 12px sentence-case title at 62% opacity, kebab to the right |

Both have `margin-bottom: 0.075u` (quiet: 10px). The kebab is a 0.27u square
target with a hover step; it opens the group's menu. A problem reported by one
of the group's services takes the aside's place in the head, so the note never
adds a row and the packing geometry is unchanged. An unnamed group has no head
line to carry a problem or a menu, so name a group that needs either.

### The layout file

`server/layout.json` is read on every `/api/state`, so an edit lands on the next
refresh. `LAYOUT_FILE` points the server at another file; a missing or broken
file falls back to a derived default board and reports a warning.

```json
{
  "lanes": [
    { "id": "aem", "name": "AEM", "items": ["author", "publish"] },
    {
      "id": "tools",
      "name": "Tools",
      "items": ["browsers", { "tile": "action/demo-etl" }]
    }
  ],
  "groups": {
    "author": { "name": "Author", "tiles": ["service/aem-author"] },
    "publish": { "name": "Publish", "tiles": ["service/aem-publish"] },
    "browsers": { "name": "Browsers", "tiles": ["launcher/chrome-dev", "launcher/opera"] }
  }
}
```

- A lane's `items` entries are either a key in `groups` or `{ "tile": "<ref>" }`
  for one bare tile — no group, no head.
- A group may appear in more than one lane; each occurrence packs on its own.
- A group's `name` is optional; leave it out for a closed block that prints no
  head.
- Tile refs: `service/<id>[:faces]`, `launcher/<id>`, `action/<id>`,
  `project/<folder>:<opener>`. A bare `service/<id>` means the standard faces —
  status (2×2), start, stop, restart, open (1×1), log (4×2). `:faces` selects a
  subset in the order written, e.g. `service/aem-author:log,status`.
- A project tile is a door: it names a folder (absolute or starting with
  `~`) and the app that opens it, and the server runs that app on the folder.
  The folder must exist and the opener must be one the Projects view knows
  (`~/.config/local-ops/projects.json`; Paseo, VS Code, IntelliJ, Terminal and
  the rest are built in). The board draws it 2×2, like the demo's Projects
  tile, and the popup pins it at 2×2 too: with three 1×1 quick tiles that is
  five units in a four-unit lane, so the pinned block is two rows with one
  empty corner. The board does not run the project scan — it derives the
  project id from the folder — so adding another folder is one ref, and the
  tile is filed under the **Projects** type.
- Sizes are `1x1`, `2x2`, `4x2`, `4x4`, resolving to the board's
  small/medium/wide/large footprints.
- Warnings: `unknown-tile`, `unknown-face`, `unknown-group`, `unknown-project`,
  `unknown-opener`, `duplicate-lane`, `duplicate-item`, `bad-*`,
  `missing-layout`. A warning never blocks the board; it prints under the pan
  and names the first problem.

### The types filter

The filter hides tiles inside groups and drops a group or lane left with none;
it never rewrites the layout file. Categories are derived from the categories
present in the layout, so the filter only offers what the board can show.

---

## 6. Tiles

### Footprints

| Name | Grid | Rendered size |
| --- | --- | --- |
| small | 1×1 | `u` |
| medium | 2×2 | `2u + gap` |
| wide | 4×2 | `4u + 3gap` × `2u + gap` |
| large | 4×4 | `4u + 3gap` × `4u + 3gap` |

### Anatomy

A tile is a real `<button>`: square corners, no radius, no card shadow, one
flat fill, a single hover step (`brightness(1.09)`), a `scale(.985)` press, and
a 2px inset accent focus ring. Every footprint uses the same six fields; the
footprint only decides which of them print. A progress rail sits on the bottom
edge, inside the tile.

| Field | Place | Rule |
| --- | --- | --- |
| icon | top-left | brand mark, else a title-case monogram from the name (`AEM Author` → `Ae`); an action mark only on a verb-only face |
| name | bottom-left | identity noun, uppercase, at most two lines; verb-only faces put their action word here |
| verb | top-right | what one tap does (`OPEN`, `RESTART`, `LAUNCH`); one word, uppercase |
| status | under the name | a 6px light, one state word, and the figure that supports it; the light alone on 1×1 |
| detail | under the name | a lowercase figure when there is no live state (`Paseo`, `never run`, `tap to tail`) |
| content | between icon and name | rich body: a message, two log lines, a description |
| progress | bottom edge, inside | automatic while a state is in flight |

Retired: the eyebrow. A category, opener or service qualifier lives in the
lane or group head, or in the tooltip. Repeating it on every face made the
small footprints unreadable.

Display matrix:

| Footprint | Prints |
| --- | --- |
| 1×1 | icon, name, light; verb too on an identity tile (pinned AEM, launcher) |
| 2×2 | icon, name, verb, light, state word, figure |
| 4×2 | all of 2×2 plus one content region (one or two lines) |
| 4×4 | all of 4×2 plus a second content region |

A verb-only face is the exception: its action mark and the action word are its
whole identity, so it spends the name slot on the verb and drops the duplicate
corner tag and light. `Ae / RESTART / AEM AUTHOR / ●` on the popup is an
identity tile, not a verb-only face.

Type scale, all relative to `u`:

| Element | Size | Notes |
| --- | --- | --- |
| name | 0.125u 1×1, 0.17u 2×2 and up | 700, 0.06em/0.04em, uppercase, two lines max |
| verb | 0.095u 1×1, 0.12u 2×2, 0.11u 4-wide | 700, 0.04–0.06em, uppercase, 75% |
| status | 0.13u 2×2/4-wide | 700 state word + 0.88em figure, one line |
| detail | 0.13–0.14u | 78% opacity, one line, ellipsis |
| content | 0.135u | 1.35 line height |
| icon | 0.22u; 0.37u 2×2 and up | identity marks inherit the tile ink |
| light | 0.075u | round, current ink; the state word carries the colour on larger faces |
| count | 0.5u | 300 weight, tabular figures |
| progress | 0.042u tall | 22% white track, 75% white fill |

Padding: `0.11u` 1×1, `0.15u` 2×2/4-wide/4×4 and on flip faces. Busy tiles
pulse the icon (900ms) and keep full opacity; the corner verb hides and the
light pulses over the progress rail. Disabled tiles drop to 26% and keep their
footprint.

### States and tones

State is what is true; tone is how it is painted.

| State | Tone | Fill | Ink |
| --- | --- | --- | --- |
| up | up | `#2b8a3e` | white |
| starting | starting | `#e8590c` | white |
| down | down | dark `#232529`, light `#f1f3f5` | `#e9ecef` / `#212529` |
| stopping | stopping | dark `#343a40`, light `#e9ecef` | `#adb5bd` / `#868e96` |
| stuck | stuck | `#b02418` | white |
| browser up without flags | **warn** | `#f2b90c`, border `#d9a400` | `#241c00` |
| action, project, log, verb-only face | plain | the down tile tokens | tile ink |
| confirm | — | `#b02418` | white |

`starting` is orange because something is happening; `warn` is yellow because
something needs attention. Never call both "amber".

Copy pattern for the status row: the word is a state and the figure is its
support — `up` + `4h 12m · pid 54654`, `starting` + `0:03`, `stopping` +
`0:02`, `no answer` + `1:12`, `down` with no figure. A tile with no live state
uses the detail slot alone: `Paseo`, `running 1h 00m`, `succeeded · 2m ago`,
`never run`, `tap to tail`. Duration formatting is the shared `formatDuration`:
`s`, `m ss`, `h mm`, `d h`.

Dot palette, used by group heads and the host chip:

| Meaning | Hex |
| --- | --- |
| up / healthy | `#40c057` |
| starting / launching | `#fd7e14` |
| stuck / failed | `#fa5252` |
| warn / needs action | `#fab005` |
| down / idle | `#868e96` |
| partial (some up) | `#228be6` |

### Faces

A live tile can flip around Y over 420ms. Each face is a full-bleed layer with
its own padding and tone, `backface-visibility: hidden`; the back face is
pre-rotated. Faces exist for secondary readings — a feed, a bar series, a count
— not for actions.

---

## 7. Pan

The board never grows a native scrollbar. The pan is the whole affordance:

| Input | Behavior |
| --- | --- |
| wheel (vertical) | pans when there is overflow and the gesture is not horizontal; leaves ⌘/Ctrl/Shift gestures to the browser |
| pointer | never pans: a press belongs to the tile under it, so a click is always a click |
| ← / → | one lane + one lane gap, smooth unless reduced motion |
| Home / End | first / last lane |
| edge fades | 26px gradient, state `start` · `middle` · `end` · `none` |
| pan thumb | `width = clientWidth / scrollWidth`, `left = scrollLeft / scrollWidth` |

Pan thumb: 3px tall, inset 18px from each side, 3px above the bottom, 28px
minimum, 999px radius, `pointer-events: none`. It fades in on any pan and out
900ms after the last scroll event, and never appears when there is nothing to
pan. It lives inside the pan's bottom padding, so it costs no row and cannot be
confused with the job strip.

The pan's scroller carries a 2px bleed (negative margin plus matching padding)
so the 2px focus ring is not clipped; the 4px this adds is subtracted when
measuring `available`.

Everywhere else, scrollbars are thin and only ink while scrolling: transparent
track and thumb at rest, thumb tinted for 900ms after a scroll event, with a
WebKit fallback of a 3px pill inside an 8px gutter. This covers the lab body,
events, live and specimen areas.

---

## 8. Job strip

One bar under the pan, only while a job runs: 9px spinner, mono label,
`Run ETL (demo) · 0:00`, padding `5px 18px 6px`, top border at 10% ink, no
background. The whole line is a button through to **Jobs**. Showing it re-runs
measurement, so the pan gives up its height while the strip is visible; whether
that costs a row depends on the window (it does not at 390×844 or 1440×900). The
strip is never layered over a lane.

---

## 9. Lab

A 400px (max 92vw) right drawer over a 42% scrim, sliding in 220ms. It opens
from the Lab button or Settings, and closes on the close button, the scrim, or
Escape. The drawer body scrolls; the head does not.

Sections, in order:

1. **Geometry** — unit, tile gap, lane gap, rows, lane width, columns
   (`target · visible`), column counts per lane.
2. **Theme** — Dark / Light.
3. **Unit** — auto/manual, a 56–104px slider in steps of 4 (disabled in auto),
   lane gap (Auto / ½× / 1× / 1½×, labelled `auto · 1.0×`), group heads
   (full/quiet), stress actions (0–6 extra wide tiles), toggles for the
   Projects lane, grid overlay, live animation.
4. **Footprints** — all four footprints at the current unit, each labelled with
   its name and rendered pixel size.
5. **Live** — the flipping, animating specimens in two lanes' worth of columns.
6. **Sample** — one tile at a chosen footprint.
7. **Tokens** — the live `:root` block plus a comment with rows, target,
   visible, unit mode, theme and head style; Copy.
8. **Events** — the last eight interactions, newest first.

Specimens are sized by their footprint, not by a lane grid, so they never
inherit packing.

---

## 10. Themes and tokens

Two themes, same geometry. Page chrome and board have separate token sets: the
board may stay dark inside a light page, which is what the mock does.

Page chrome:

```css
html[data-theme='dark'] {
  --page-bg: #16171a;      --page-ink: #c1c2c5;   --page-dim: #868e96;
  --panel: #1f2124;        --panel-border: #2f3237;
  --field: #26282c;        --field-border: #3b3e44;
  --accent: #fd7e14;       --scroll-thumb: rgba(193,194,197,.4);
  --code: #141518;
}

html[data-theme='light'] {
  --page-bg: #f4f5f7;      --page-ink: #212529;   --page-dim: #6c757d;
  --panel: #ffffff;        --panel-border: #dee2e6;
  --field: #f1f3f5;        --field-border: #ced4da;
  --accent: #e8590c;       --scroll-thumb: rgba(33,37,41,.32);
  --code: #f8f9fa;
}
```

Board:

```css
.board[data-theme='dark'] {
  --canvas: #242424;       --ink: #c1c2c5;        --dim: #909296;
  --icon: #868e96;         --tile: #232529;       --tile-ink: #e9ecef;
  --tile-border: #303338;  --stop-bg: #343a40;    --stop-ink: #adb5bd;
  --start-glyph: #8ce99a;  --stop-glyph: #ffa8a8;
  --fade: #242424;         --bars: rgba(193,194,197,.16);
}

.board[data-theme='light'] {
  --canvas: #ffffff;       --ink: #212529;        --dim: #868e96;
  --icon: #868e96;         --tile: #f1f3f5;       --tile-ink: #212529;
  --tile-border: #ced4da;  --stop-bg: #e9ecef;    --stop-ink: #868e96;
  --start-glyph: #2f9e44;  --stop-glyph: #e03131;
  --fade: #ffffff;         --bars: rgba(33,37,41,.16);
}
```

Geometry tokens live on `:root` and are written by the layout engine:
`--u`, `--gap`, `--lane-gap`. The accent is the only saturated chrome color;
green, yellow, and red appear only as state.

---

## 11. Responsive record

Measured in headless Chrome with exact device metrics, against the mock:

| Viewport | Target | Visible | Unit | Rows |
| --- | --- | --- | --- | --- |
| 390×844 | 1.1 | 1.24 | 64 | 9 |
| 800×600 | 2.1 | 2.68 | 64 | 6 |
| 1024×768 | 3.1 | 3.28 | 64 | 8 |
| 1440×900 | 3.1 | 3.53 | 80 | 8 |
| 1680×1050 | 4.1 | 4.51 | 72 | 11 |
| 1920×1080 | 4.1 | 4.67 | 80 | 10 |
| 2560×1440 | 5.1 | 5.00 (no overflow) | 80 | 14 |

Columns per lane are `[2, 1, 1, 1]` at every size except 800×600, where the
six-row budget forces the AEM lane to `[3, 1, 1, 1]`: the Author group continues
once and Publish opens a third column. The AEM lane holds two groups, and the
second cannot fit under the first inside the row budget, so the lane normally
spends two columns. At 2560 the taller window still renders those eight rows per
group, so the composition holds; the whole board fits and `visible` is simply
the five columns present, with no next column to peek.

Edge cases checked:

- 1440×300 → 2 rows. The AEM lane becomes six columns: the 2×2 status and the
  four 1×1 verbs share the first, each 4×2 demotes to 1×1, and no tile is split.
- 1440×200 → 1 row; every tile is 1×1 and the AEM lane packs into four columns.
- 800×600 with a job running → still 6 rows, no clipping.
- 390×844 with a job running → still 9 rows; the strip takes pan height the
  board did not need, and gives it back when the job ends.
- 800×600 with six stress actions → the Tools group continues into a third
  column, `3 / 1 / 3 / 1`, with one horizontal pan.
- 2560 → no overflow, no thumb, no fades.
- Narrow drawer (390) → 358px wide, zero scrollbar gutter, controls fit.
- Light and dark at every size; no console errors; `npm test` 180/180.

---

## 12. Interaction script (mock only)

The mock is not just a picture. Services and browsers move through their real
states on timers: Start puts a service into `starting` for 4.2s, then `up`;
Stop confirms in place (`SURE?`) and returns to `down`; Restart goes through
`starting`; Open and Log only log events. The demo action runs for 7s, owns the
job strip, and its job tile carries `starting` while it runs. The types
filter narrows the board to one category (the Projects filter re-enables that
lane), Home restores everything, Settings opens the lab, and refresh re-renders.

---

## 13. Deep links

A URL fully describes the board, which is how each state gets screenshotted:

```
metro.html?theme=light&unit=88&heads=quiet&lanegap=0.5&stress=3&projects=off&grid=on&live=off&filter=actions
```

| Param | Values | Effect |
| --- | --- | --- |
| `theme` | `dark`, `light` | page + board theme |
| `unit` | 56–104, step 4 | forces manual sizing |
| `heads` | `full`, `quiet` | group head style |
| `lanegap` | `auto`, `0.5`, `1`, `1.5` | lane gap ratio |
| `stress` | 0–6 | extra wide action tiles |
| `projects` | `off` | hides the Projects lane |
| `grid` | `on` | grid overlay |
| `live` | `off` | freezes live specimens |
| `filter` | `all`, `services`, `browsers`, `actions`, `projects` | types filter |

---

## 14. Accessibility and motion

- The pan is a focusable region labelled "Lanes". It carries a 2px inset accent
  ring, because the pan thumb is not a control and does not advertise keyboard
  use on its own.
- Tiles are buttons with explicit `aria-label`s; disabled actions are really
  `disabled`, not just dimmed.
- The lab is `aria-hidden` when closed, and the Lab button carries
  `aria-expanded`.
- Arrow keys, Home, and End pan; Escape closes the lab.
- `prefers-reduced-motion` removes tile, progress, spinner, flip, pan-thumb,
  fade and drawer transitions. The board still works.
- The job strip is `role="status"` with `aria-live="polite"`; its one control is
  a real button through to Jobs.
- Lane names are decorative headings (`aria-hidden` when empty); the group head
  is the accessible name of its menu.

---

## 15. Port status

The port is in: `src/` renders the board from `server/layout.json` with the
mock's geometry, packing, and affordances.

| Area | Now in `src/` |
| --- | --- |
| composition | `server/layout.json` → `server/layout.mjs` → `layout` in `/api/state` |
| client shape | `src/lib/layout.js` (`layoutFromState`, `filterLayout`, `entityFor`) |
| geometry + packing | `src/lib/board.js`, measured by `src/hooks/useBoardLayout.js` |
| board | `src/views/Board.jsx`, `src/components/BoardFragment.jsx`, `src/components/tiles/*` |
| overflow affordance | 3px auto-fading pan thumb, edge fades, wheel/trackpad/keys (`BoardPan.jsx`) |
| unit | 64–80 auto, stepped down only to save the tier floor; 56–104 manual |
| lane gap | 0.5u under 1200px, 1u above; manual ½/1/1½× in Settings |
| wrap | never wraps; lanes pan |
| group head | full / quiet, stored with the other board preferences |
| job strip | `role="status"`, click-through to Jobs |
| project tile | `project/<folder>:<opener>` → a 2×2 door opened by the server (`ProjectTile.jsx`, `useProjectOpen.js`) |
| popup | same 72px head, canvas and tiles as the dashboard; one unnamed lane → `Quick actions` group |

---

## 16. Files

| File | Role |
| --- | --- |
| `demo/metro.html` | reference implementation; tokens, engine, markup, lab |
| `docs/metro.md` | this contract |
| `server/layout.json` | the authored lanes, groups and tile refs |
| `server/layout.mjs` | ref resolution (services, launchers, actions, project folders), defaults, warnings |
| `src/lib/board.js` | tiers, unit, footprints, packing, coverage |
| `src/lib/layout.js` | client normalization and the types filter |
| `src/hooks/useBoardLayout.js` | pan measurement, packing, coverage |
| `src/hooks/useProjectOpen.js` | one open-in-app request, its busy tile and error |
| `src/components/BoardFragment.jsx` | fragment head, menu, positioned grid |
| `src/components/tiles/*` | service, launcher, action and project faces |
| `src/components/BoardPan.jsx` | pan input, thumb, edge fades |
| `src/views/Board.jsx` | board composition, drawers, job strip |
| `src/Popup.jsx` | one unnamed lane with a `Quick actions` group of pinned tiles |
| `src/views/SettingsView.jsx` | Settings shell; `settings/BoardTile.jsx` holds the board controls |
| `src/styles.css` | board, lane, fragment, tile and page rules |
| `README.md` | product docs; demo section links here |
