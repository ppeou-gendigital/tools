# Metro board — design language

Metro is a board language: flat square tiles, one accent, no shadows, no cards,
no page scroll. The board is a row of authored lanes that pan sideways; each
lane is a 4-unit column of closed groups; each group packs its tiles on a
half-cell grid. Everything below derives from one unit, so a tile has the same
proportions at every viewport.

Three artifacts, three jobs:

| Artifact | What it is |
| --- | --- |
| `demo/metro.html` | the reference implementation: tokens, engine, markup, and a lab drawer for measuring. No build, no server, mock data only. |
| `docs/metro.md` | this document: the language and the geometry contract. |
| `src/` | one implementation of it. Same geometry, its own tile kinds; those are documented in the README, not here. |

Open the mock directly (`open demo/metro.html`) or through Vite at
`/demo/metro.html`. Where the mock and this document disagree, one of them is
wrong — fix it. This document stops at the board: what a tile *does* is the
host app's business.

If you are here to build your own board, read [geometry](#4-geometry) and
[lanes and packing](#5-lanes-columns-packing) first, then
[adopting the language](#12-adopting-the-language).

1. [Vocabulary](#1-vocabulary)
2. [Anatomy](#2-anatomy)
3. [Page head](#3-page-head)
4. [Geometry](#4-geometry)
5. [Lanes, columns, packing](#5-lanes-columns-packing)
6. [Tiles](#6-tiles)
7. [Pan](#7-pan)
8. [Job strip](#8-job-strip)
9. [Themes and tokens](#9-themes-and-tokens)
10. [Responsive record](#10-responsive-record)
11. [Accessibility and motion](#11-accessibility-and-motion)
12. [Adopting the language](#12-adopting-the-language)
13. [Reference files](#13-reference-files)

---

## 1. Vocabulary

The words below are canonical. Use them in prose, comments, commit messages, and
class names. The "never" column is not pedantry: the old synonyms each hid a
different meaning, which is how lane/column/group drifted.

| Term | What it is | Never say |
| --- | --- | --- |
| **Metro** | the visual language: flat square tiles, one accent, quiet chrome | "Metro style", "Windows theme" |
| **page** | the whole board view: one viewport, no page scroll | screen, shell |
| **page head** | the 72px chrome: brand, filter, nav, state, actions | header, navbar, toolbar |
| **board** | everything under the page head that holds the pan and job strip | dashboard, canvas, surface, grid |
| **pan** | the horizontal viewport over the lanes; you *pan* it | scroller, strip, track |
| **pan thumb** | the 3px position bar, inked only while panning | rail, scrollbar, slider |
| **edge fade** | the 26px gradient marking a pannable side | shadow, mask |
| **lane** | a user-defined track: a 4-unit column holding closed groups and bare tiles, in authored order, with an optional name | column, strip, section, tile group |
| **column** | one 4-unit grid inside a lane; a lane opens another when its items no longer fit | lane, page, stack |
| **row** | one unit of height; the row budget is `maxRows` | line |
| **tile** | one clickable Metro rectangle | card, button, widget, magnet |
| **mark** | an xs tile: an icon and nothing else | icon button, chip, badge |
| **group** | a closed block of tiles authored inside a lane; nothing outside it may sit inside its block; optional name | widget, card, board |
| **fragment** | one column's slice of a group; a group too tall for one column continues in the next | part, chunk |
| **group head** | dot · title · aside · kebab above a named group's tiles | header, title bar |
| **bare tile** | a tile placed directly in a lane, outside any group | loose tile, orphan |
| **layout file** | the authored lanes, groups, and tile refs | config, manifest, layout config |
| **kebab** | the ⋯ menu in a group head | dots, overflow, menu icon |
| **types filter** | the optional "All types" control in the page head | category select, dropdown |
| **board prefs** | what a board remembers about drawing itself: unit mode, unit, lane gap, head style | settings, layout config |

Measurement and state words:

| Term | What it is | Never say |
| --- | --- | --- |
| **unit (`u`)** | edge of a 1×1 tile; auto 64–80, manual 56–104, stepped by 4 | cell, scale, zoom |
| **tile gap** | space between tiles and between columns; `u/8` | gutter, margin |
| **lane gap** | space between lanes; ½u or 1u auto, ½/1/1½× manual | column gap |
| **lane width** | `4u + 3 tile gaps` — one column, not the whole lane | group width |
| **footprint** | xs mark · 1×1 small · 2×2 medium · 4×2 wide · 4×4 large | shape, size class, span |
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
`fitSize()`; prose says footprint. A flipping tile is not part of the language
the app ships; the mock's flip specimen is an illustration only.

Casing: source strings stay sentence case ("Stop", "Chrome Dev"); the CSS
uppercases tile labels and full group titles. Quiet heads opt out. The page
chrome is sentence case.

---

## 2. Anatomy

```
page
├─ page head            72px: brand · types filter · nav · state · actions
├─ board                fills the rest of the viewport
│  ├─ pan               horizontal viewport (edge fades + pan thumb)
│  │  └─ lane           authored track, optional name on the line above
│  │     └─ column      a 4-unit grid, row budget tall, packed in half cells
│  │        └─ fragment one group's slice, head (when named) over its tiles
│  │           └─ tile  footprint xs · 1×1 · 2×2 · 4×2 · 4×4
│  └─ job strip         spinner · label · elapsed, only while a job runs
└─ (optional) controls  wherever the host app keeps them; not part of the board
```

A **lane** is what the user authors: a column of closed groups and bare tiles
with an optional name. A **group** is a block inside that lane whose tiles never
mix with anything outside it. A **column** is a 4-unit slice of the lane; when
the items no longer fit, the lane opens another one and continues to the right.
So a lane may hold several groups, and a group may need more than one column —
but a group never spans two lanes, and a lane never loses an item to a
neighbour.

The board owns the viewport: no page scroll, no native board scrollbar. A host
app that also has ordinary pages keeps them scrolling; only the board view is
fixed. Board preferences (unit mode, unit, lane gap, head style) live with the
app's other settings, not in the layout file: they are how this window draws
the board, not what the board contains. The reference app puts them in a Board
tile in Settings; the mock puts them in its lab drawer. Neither panel is part
of the language.

---

## 3. Page head

Fixed 72px, `padding: 0 20px`, `gap: 18px`, panel background, one bottom border.
It never scrolls.

| Slot | Spec |
| --- | --- |
| brand | 44px square, 12px radius, accent fill, white glyph, accent-tinted shadow |
| title / subtitle | 17px/700 tracking −0.015em; 12px dim, truncating |
| types filter | 34px tall, 8px radius, field fill; select with a custom chevron |
| nav | Home · Projects · Monitor · Jobs · Settings, 34px tall, 8px radius; current = accent fill, white |
| state | 8px dot plus the host in 11.5px mono, dim |
| actions | refresh, monitor, theme, in 32px square icon buttons |

That table is the mock's head, which is the reference. An implementation may
compact it — this app's brand square is 28px and its gaps are tighter — as long
as the slots, the 72px line and the collapse discipline hold.

The reference collapse order, so the head never overflows:

| Condition | What goes |
| --- | --- |
| width ≤ 1180 | subtitle |
| width ≤ 980 | nav labels (icons remain) |
| width ≤ 780 | types filter |
| width ≤ 640 | host chip; padding drops to 14px |
| width ≤ 520 | nav entirely |
| height ≤ 560 | head to 56px, brand 32px, title 15px |

Hiding is not the only option, but it is the cheapest: a head that **wraps** to
a second row still looks fine, and it spends board height — at 800×600 this app's
head wraps to 120px and the board loses a row (6 → 5). Decide which cost you
want; never let the head scroll or overlap the pan.

The state dot is the overall condition: red if anything is stuck, yellow while
anything starts or stops, green when all are up, blue when some are up, gray
when none are. It is the only place a colour summarises the whole board.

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
unit (56–104, step 4) overrides all of this and may cut the floor.

### 4.2 Gaps

```
tile gap  = round(u / 8)          → 8px at u64, 9px at u72, 10px at u80
half cell = (u − tile gap) / 2    → 28px at u64, 35px at u80
lane gap  = round(u × ratio)      → 32px at u64 below 1200px
lane width = 4u + 3 · tile gap    → 280px at u64, 315px at u72, 350px at u80
group gap = round(u / 2)          → 32px at u64, 40px at u80
```

A fragment grid is eight half tracks, not four whole ones: two half tracks plus
their shared gap measure exactly one unit, and eight half tracks plus seven gaps
measure the lane. That is what lets an **xs** mark be a real footprint without
moving any older one: a small tile spans 2×2 half cells, and four xs marks cover
the same 2×2 block.

Auto lane-gap ratio:

| Viewport width | Ratio | At u64 |
| --- | --- | --- |
| < 1200 | 0.5u | 32px |
| ≥ 1200 | 1u | 64px |

Manual values: ½×, 1×, 1½×. Manual wins over the floor; auto never does.

### 4.3 Rows

The row budget comes from the height left after the page head, the pan's own
padding, and the optional lane name line:

```
headH    = 0.345u
laneHead = 0.3u when any lane is named, else 0
PAN_FOOT = 36                                    (job strip + thumb + fades)
height   = max(pan.clientHeight − PAN_FOOT − laneHead, u)
maxRows  = max(1, floor((height − headH + tileGap) / (u + tileGap)))
```

A column is exactly `maxRows` rows tall: `maxRows · u + (maxRows − 1) · gap`.
Once any group on the board is named, its head line is charged against the
budget too, so a group and its head still fit inside one column. The head line is
`0.345u` in both styles, and the packer charges exactly that: the title's line
plus its breathing room.

Measure the pan, not the window. A board that paints a loader first can have no
pan at mount; a board whose first measure fell back to the window height would
pack against a budget it does not have. Re-measure when the lanes arrive as well
as when the pan resizes.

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
that it pans without a scrollbar. Coverage is counted in **4-unit columns**, not
groups: a lane that continued into a second column contributes two, so a
wrapped group spends two of the tier's columns.

Before render, the engine estimates coverage from uniform lane widths, which is
what lets it choose the unit:

```
available = max(scroller.clientWidth − 4, 240)   (4px: 2px focus bleed each side)
laneStep  = laneWidth + laneGap
whole     = max(1, floor((available + laneGap) / laneStep))
part      = clamp((available − whole · laneStep) / laneWidth, 0, 1)
estimate  = whole + part
```

`part` interpolates only within the next lane, so a wide window estimates
`3.33`, never `4.0` from leftover space. The 240 floor keeps a hostile
measurement (a hidden scroller, a font not yet loaded) from packing a
zero-width board. After render, `visible` is measured from the DOM — for every
4-unit column, the fraction of its width inside the pan, capped at 1. On a
single-column board the two agree; with a wrapped lane the measured value comes
out slightly higher, because a column gap (`u/8`) is smaller than a lane gap
(½u or 1u).

Worked example, 800×600 in the mock: `u64`, `gap8`, `laneGap32`, `laneWidth280`,
`available 764 → whole 2, part 0.50, estimate 2.50`; measured 2.68 with the
mock's three-column Compute lane; `maxRows 6`. The same viewport in this app —
with its 120px wrapped head — is `u64`, `maxRows 5`, measured 2.59.

---

## 5. Lanes, columns, packing

### Composition

The board is authored, not derived. The layout file lists lanes in order; each
lane lists its items in order, and an item is either a group or a bare tile. The
host resolves each tile ref into a descriptor and the client renders exactly
that — it never invents a lane, reorders a group, or moves a tile between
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
  unless the second one's first fragment fits whole under the first, below the
  group gap.
- Packing is first-fit: rows top to bottom, x left to right, on the eight
  half-cell tracks. Tiles are never split, reordered, or overlapped; a tile's
  size is a whole number of half cells.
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
| xs mark | any | xs |

An xs mark is one half cell: it costs half a row, and four of them take the room
of one small tile. The fallback reacts to the row budget only. Panning never
changes a footprint, which is what keeps the board from shuffling under the
pointer.

Continuation columns count toward coverage, so a lane that wraps spends two of
the tier's columns. A normal consequence, not a bug: the Compute lane holds two
groups (Control plane and Workers); at 1440×900 Control plane fills one column
and Workers cannot fit under it, so the lane reads as two columns.

### Group heads

| Style | Looks |
| --- | --- |
| **full** (default) | state dot, `0.14u` uppercase title, aside right-aligned in `0.115u` mono, kebab |
| **quiet** | no dot, no aside; 12px sentence-case title at 62% opacity, kebab to the right |

The head line is `0.345u` tall in both styles. The kebab is a `0.27u` square
target with a hover step; it opens the group's menu. An aside is one short
fact — a count, an IP — and a problem reported by the group can take its place,
so the note never adds a row and the packing geometry is unchanged. An unnamed
group has no head line to carry a problem or a menu, so name a group that needs
either.

### The layout file

The file is read on every state fetch, so an edit lands on the next refresh. A
missing or broken file falls back to a derived default board and reports a
warning. An example file:

```json
{
  "lanes": [
    { "id": "compute", "name": "Compute", "items": ["control", "workers"] },
    { "id": "browsers", "items": ["browsers"] },
    { "id": "tools", "name": "Tools", "items": ["jobs", { "tile": "tool/alerts" }] }
  ],
  "groups": {
    "control": { "name": "Control plane", "tiles": ["node/control-1"] },
    "workers": { "name": "Workers", "tiles": ["node/worker-04"] },
    "browsers": { "name": "Browsers", "tiles": ["launcher/chrome", "launcher/firefox"] },
    "jobs": { "name": "Jobs", "tiles": ["job/backup"] }
  }
}
```

- A lane's `items` entries are either a key in `groups` or `{ "tile": "<ref>" }`
  for one bare tile — no group, no head.
- A group may appear in more than one lane; each occurrence packs on its own.
- A group's `name` is optional; leave it out for a closed block that prints no
  head.
- A tile ref is the host's own syntax; the packer only needs the resolved
  `size` (`xs`, `1x1`, `2x2`, `4x2`, `4x4`), and the renderer also needs `kind`
  and `ref` to find the entity behind it.
- Warnings: unknown tile, bad ref, duplicate lane, duplicate item, missing file.
  A warning never blocks the board; it prints under the pan and names the first
  problem.

An optional types filter hides tiles inside groups and drops a group or lane
left with none; it never rewrites the layout file. Derive the categories from
the tiles actually present, so the filter only offers what the board can show.

---

## 6. Tiles

### Footprints

| Name | Half cells | Rendered size |
| --- | --- | --- |
| xs | 1×1 | `(u − gap) / 2` |
| small | 2×2 | `u` |
| medium | 4×4 | `2u + gap` |
| wide | 8×4 | `4u + 3gap` × `2u + gap` |
| large | 8×8 | `4u + 3gap` × `4u + 3gap` |

`xs` is a destination **mark**, not a smaller data tile: it prints the icon,
centred on both axes, and nothing else — no name, verb, status, detail, content
or progress rail. Its label and state live in the tooltip and the accessible
name. A tile that has to spell out live state stays larger. xs is for a lane of
destinations you can already name from the head above it; it is not for data you
must read at a glance.

### Anatomy

A tile is a real `<button>`: square corners, no radius, no drop shadow, one flat
fill, a single hover step (`brightness(1.09)`), a `scale(.985)` press, and a 2px
inset accent focus ring. Every footprint uses the same set of fields; the
footprint only decides which of them print. A progress rail sits on the bottom
edge, inside the tile.

| Field | Place | Rule |
| --- | --- | --- |
| icon | top-left | a brand glyph, else a title-case monogram from the name (`Node 12` → `No`); an action mark only on a verb-only tile |
| name | bottom-left | identity noun, uppercase, at most two lines; a verb-only tile puts its action word here |
| verb | top-right | what one tap does (`OPEN`, `RESTART`, `LAUNCH`); one word, uppercase |
| status | under the name | a light, one state word, and the figure that supports it; the light alone on 1×1 |
| detail | under the name | a lowercase figure when there is no live state (`rack b3`, `never run`, `tap to tail`) |
| content | between icon and name | rich body: a message, two log lines, a description |
| progress | bottom edge, inside | automatic while a state is in flight |

Retired: the eyebrow. A category, opener or service qualifier lives in the lane
or group head, or in the tooltip. Repeating it on every tile made the small
footprints unreadable.

Display matrix:

| Footprint | Prints |
| --- | --- |
| xs | icon only |
| 1×1 | icon, name, light; verb too on an identity tile |
| 2×2 | icon, name, verb, light, state word, figure |
| 4×2 | all of 2×2 plus one content region (one or two lines) |
| 4×4 | all of 4×2 plus a second content region |

A verb-only tile is the exception: its action mark and the action word are its
whole identity, so it spends the name slot on the verb and drops the duplicate
corner tag and light. A tile that has an identity and an action (`No / DRAIN /
NODE 12 / ●`) is an identity tile, not a verb-only tile.

Type scale, all relative to `u`:

| Element | Size | Notes |
| --- | --- | --- |
| name | 0.125u 1×1; 0.135u default; 0.17u 2×2 and up | 700, 0.04–0.06em, uppercase, two lines max |
| verb | 0.095u 1×1, 0.12u 2×2, 0.11u 4-wide | 700, 0.04–0.06em, uppercase, 75% |
| status | 0.13u (0.135u 4-wide) | 700 state word + 0.88em figure, one line |
| detail | 0.13u; 0.14u 2×2; 0.135u 4-wide | 78% opacity, one line, ellipsis |
| content | 0.135u | 1.35 line height |
| icon | 0.22u; 0.37u 2×2; 0.24u xs | identity marks inherit the tile ink |
| light | 0.075u | round, current ink; the state word carries the colour on larger tiles |
| progress | 0.042u tall | 22% white track, 92% white fill |
| padding | 0.11u; 0.15u 2×2 and up; 0.05u xs | |

Busy tiles pulse the icon (900ms) and keep full opacity; the corner verb hides
and the light pulses over the progress rail. Disabled tiles drop to 26% and keep
their footprint.

### States and tones

State is what is true; tone is how it is painted. Map your app's conditions
onto these roles rather than inventing a fill.

| State | Tone | Fill | Ink |
| --- | --- | --- | --- |
| up | up | `#2b8a3e` | white |
| starting | starting | `#e8590c` | white |
| down | down | dark `#232529`, light `#f1f3f5` | `#e9ecef` / `#212529` |
| stopping | stopping | dark `#343a40`, light `#e9ecef` | `#adb5bd` / `#868e96` |
| stuck | stuck | `#b02418` | white |
| needs attention | **warn** | `#f2b90c`, border `#d9a400` | `#241c00` |
| no live state | plain | the down tile tokens | tile ink |
| confirm | — | `#b02418` | white |

`starting` is orange because something is happening; `warn` is yellow because
something needs attention. Never call both "amber".

Copy pattern for the status row: the word is a state and the figure is its
support — `up` + `4h 12m · pid 54654`, `starting` + `0:03`, `stopping` +
`0:02`, `no answer` + `1:12`, `down` with no figure. A tile with no live state
uses the detail slot alone: `rack b3`, `running 1h 00m`, `succeeded · 2m ago`,
`never run`, `tap to tail`.

Dot palette, used by group heads and the page head state:

| Meaning | Hex |
| --- | --- |
| up / healthy | `#40c057` |
| starting / launching | `#fd7e14` |
| stuck / failed | `#fa5252` |
| warn / needs action | `#fab005` |
| down / idle | `#868e96` |
| partial (some up) | `#228be6` |

---

## 7. Pan

The board never grows a native scrollbar. The pan is the whole affordance:

| Input | Behavior |
| --- | --- |
| wheel | a vertical wheel pans by its own delta; ⌘/Ctrl/Shift gestures stay with the browser |
| trackpad (horizontal) | natural pan, no snap: the board rests where the gesture leaves it |
| pointer | never pans: a press belongs to the tile under it, so a click is always a click |
| ← / → | previous / next lane |
| Home / End | first / last lane |
| edge fades | 26px gradient, state `start` · `middle` · `end` · `none` |
| pan thumb | `width = clientWidth / scrollWidth`, `left = scrollLeft / (scrollWidth − clientWidth) × (track − width)` |

No snap: a snap stop fought every pan — a flick jumped forward or sprang back,
and a wide lane's interior has no honest stop. The board rests where it is left.
What it may keep is the reader's place: a board that is thrown away on close can
store the resting offset a moment after the last scroll (160ms), clamp it to the
content it has at that point, and re-apply it when a lane arrives late. A board
that is a full page usually takes no key and opens at the start.

Pan thumb: 3px tall, inset 18px from each side, 3px above the bottom, 28px
minimum, 999px radius, `pointer-events: none`. It fades in on any pan and out
900ms after the last scroll event, and never appears when there is nothing to
pan. It lives inside the pan's bottom padding, so it costs no row and cannot be
confused with the job strip.

The pan's scroller carries a 2px bleed (negative margin plus matching padding)
so the 2px focus ring is not clipped; the 4px this adds is subtracted when
measuring `available`. The scroller is focusable, labelled, and sets
`overscroll-behavior-x: contain` so a trackpad flick at the end does not
navigate back.

Everywhere else, scrollbars are thin and only ink while scrolling: transparent
track and thumb at rest, thumb tinted for 900ms after a scroll event, with a
WebKit fallback of a 3px pill inside an 8px gutter. This covers drawers, logs
and panels — never the board.

---

## 8. Job strip

One bar under the pan, only while a job runs: 9px spinner, mono label,
`Backup volumes (demo) · 0:00`, padding `5px 18px 6px`, top border at 10% ink, no
background. The whole line is a button through to the jobs list. Showing it
re-runs measurement, so the pan gives up its height while the strip is visible;
whether that costs a row depends on the window (it does not at 390×844 or
1440×900). The strip is never layered over a lane, and it is `role="status"`
with a polite live region.

---

## 9. Themes and tokens

Two themes, same geometry. Page chrome and board have separate token sets, so a
host may keep the board on its own theme even while the page changes; the mock
drives both from one switch, and the reference app follows its UI library's
scheme. The **roles** below are the contract; the reference app fills them from
its UI library's palette (Mantine's body, text, dimmed and default-border), the
mock fills them from the blocks underneath.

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

Geometry tokens live on the board root and are written by the engine:
`--u`, `--gap`, `--lane-gap`, `--group-gap`, `--head-h`, `--lane-head-h`. The
fragment grid derives `--half` from `--u` and `--gap`; nothing else may
hard-code a pixel size that changes with the unit. The accent is the only
saturated chrome colour; green, yellow, and red appear only as state.

---

## 10. Responsive record

Measured in headless Chrome with exact viewport emulation, against the mock:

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
six-row budget forces the Compute lane to `[3, 1, 1, 1]`: Control plane continues
once and Workers opens a third column. The Compute lane holds two groups, and the
second cannot fit under the first inside the row budget, so the lane normally
spends two columns. At 2560 the taller window still renders those eight rows per
group, so the composition holds; the whole board fits and `visible` is simply
the five columns present, with no next column to peek.

The same language on the app's two boards, measured the same way:

| Board | Viewport | Unit | Gap | Lane gap | Rows | Pan | Visible |
| --- | --- | --- | --- | --- | --- | --- | --- |
| popup | 800×600 | 80 manual | 10 | 40 | 4 | 800×489 | 2.00 |
| dashboard | 1440×900 | 80 | 10 | 80 | 8 | 1440×828 | 3.00 |
| dashboard | 800×600 | 64 | 8 | 32 | 5 | 800×480 | 2.59 |
| dashboard | 390×844 | 64 | 8 | 32 | 8 | 390×698 | 1.24 |

The popup pins a manual unit of 80, because a 1×1 tile has to be the same size
there as on the home board, whose auto mode never exceeds 80. At 800×600 that
gives 4 rows and a column budget of 377.6px (`4·80 + 3·10` plus the 27.6px
head); its three 350px lanes start at x 0, 390 and 780, so the third is entirely
off-screen until the reader pans, and `visible` is exactly 2.00. The dashboard
at 800×600 loses a row to its wrapped head (6 → 5); that is a head decision, not
a geometry one.

The popup is the tight case: two full lanes (350 + 40 + 350) use 740px of the
764px available, leaving 24px — less than the 35px a 10% peek needs, so the
third lane is entirely off-screen and the readout is exactly 2.00, with no
fractional column. The estimate agrees, because the next lane would start past
the edge.
The pinned unit is never re-chosen by the fit check, which is what makes a
glance at the popup match the same tile on the home board.

Edge cases checked:

- 1440×300 → 2 rows. The Compute lane becomes six columns: the 2×2 status and the
  four 1×1 verbs share the first, each 4×2 demotes to 1×1, and no tile is split.
- 1440×200 → 1 row; every tile is 1×1 and the Compute lane packs into four columns.
- 800×600 with a job running → still 6 rows, no clipping.
- 390×844 with a job running → still 9 rows; the strip takes pan height the
  board did not need, and gives it back when the job ends.
- 800×600 with six stress actions → the Tools group continues into a third
  column, `3 / 1 / 3 / 1`, with one horizontal pan.
- 2560 → no overflow, no thumb, no fades.
- Narrow viewport (390) → one full lane plus a 0.24 sliver, no scrollbar
  gutter.
- Light and dark at every size; no console errors; `npm test` 311/311.

---

## 11. Accessibility and motion

- The pan is a focusable region labelled for what it holds ("Lanes" in the
  mock; each board names its own). It carries a 2px inset accent ring, because
  the pan thumb is not a control and does not advertise keyboard use on its own.
- Tiles are buttons with explicit `aria-label`s; disabled actions are really
  `disabled`, not just dimmed. Destinations that do not apply to the current
  page stay focusable, carry `aria-disabled`, and name the reason in their
  label, so the tab order walks the lane instead of dropping it.
- Arrow keys, Home, and End pan. A programmatic scroll is instant when
  `prefers-reduced-motion` is set.
- `prefers-reduced-motion` removes tile, progress, spinner, pan-thumb and fade
  transitions. The board still works.
- The job strip is `role="status"` with `aria-live="polite"`; its one control is
  a real button through to the jobs list.
- Lane names are decorative headings (`aria-hidden` when empty); the group head
  is the accessible name of its menu.
- A wrapped head is a layout change, not a focus problem: keep the filter and
  nav reachable in DOM order whatever the width.

---

## 12. Adopting the language

### Load-bearing constants

| Constant | Value | Why it cannot drift |
| --- | --- | --- |
| `MIN_UNIT` / `MAX_UNIT` | 56 / 104 | the manual range; below 56 labels stop fitting, above 104 the tiles stop reading as tiles |
| `AUTO_MIN` / `AUTO_MAX` | 64 / 80 | auto never draws smaller than 64 or larger than 80, even on a huge monitor |
| `COLUMNS` | 8 half cells | four whole units; xs, 1×1, 2×2 and 4-wide all land on it |
| `LANE_PEEK` | 0.1 | the promise that the board pans |
| `PAN_FOOT` | 36px | the row budget's fixed reserve for the strip and fades |
| tile gap | `round(u/8)` | keeps a half cell exact at every unit |
| lane gap | `round(u × 0.5 or 1)` | ½u below 1200px, 1u above |
| group gap | `round(u/2)` | groups read as separate blocks |
| head height | `0.345u` | the packer charges exactly what the renderer prints |
| lane name height | `0.3u` | one line, charged only when any lane is named |

### Engine contract

The engine is pure and takes the pan, not the window:

```js
measureBoard({
  viewportWidth, viewportHeight,   // for the tier and the comfortable unit
  panWidth, panHeight,             // the real board viewport
  unitMode,                        // 'auto' | 'manual'
  unit,                            // 56–104, used only in manual
  laneGap,                         // 'auto' | 0.5 | 1 | 1.5
  laneHeads,                       // true when any lane is named
})
// → { u, gap, laneGap, laneWidth, headHeight, groupGap, laneHeadHeight,
//     maxRows, target, tier, estimate }
```

`packBoard(lanes, geom)` returns, per lane, `columns[]` of `{ fragments, height }`;
a fragment is `{ kind, id, name, head, reserve, continued, rows, height, tiles[] }`
with `rows` a row count, and a tile is `{ r, x, w, h, size }` in half cells.
`visibleColumns(rects, viewport)` turns the rendered `.lane-column` rectangles
into the coverage number.

### DOM and token contract

```
.board-view[data-heads='full'|'quiet']   style="--u … --lane-head-h"
  .board-pan                             fades + thumb
    .board-scroller[role=region][tabindex=0]
      .board-lanes                       display:flex; gap: var(--lane-gap)
        .board-lane                      one authored lane
          .lane-name                     height: var(--lane-head-h)
          .lane-columns                  gap: var(--gap)
            .lane-column                 gap: var(--group-gap)
              .board-fragment            head + grid
                .group-head              height: var(--head-h)
                .fragment-grid           8 half tracks; rows from the fragment
                  .metro-tile[data-size][data-tone]  grid-column / grid-row
```

Set the six geometry custom properties on the board root from the measured
`geom`; position tiles with `grid-column: ${x+1} / span ${w}` and
`grid-row: ${r+1} / span ${h}`. If a tile is not one of your kinds, render
nothing rather than a placeholder: the packer already reserved its cell, and a
blank cell is more honest than a lie.

### Traps

1. **No native board scrollbar.** It costs a row and fights the pan; use the 3px
   thumb inside the pan's bottom padding.
2. **A group head costs a row.** Once any group is named, every fragment
   reserves the line, so an unnamed group in a named board still pays it.
3. **xs is a mark, not a mini tile.** No name, no state word, no content. Put
   the label in the tooltip and the accessible name.
4. **The focus bleed is 4px.** Subtract it from `available` or the estimate
   claims a sliver that is not there.
5. **Auto steps down only.** A wider window must not make tiles bigger than the
   comfortable unit; a manual unit may cut the floor.
6. **A wrapped group opens a new column** and counts against the tier, so a
   lane can spend two or three of the promised columns.
7. **Count `n` lane gaps in the fit formula, not `n − 1`.** The peek lives in
   the gap after the last whole lane.
8. **Fallback is height-only.** Panning must not re-flow a tile; changing the
   window may, once, on the next measure.
9. **Measure the pan, then measure again** when the lanes arrive. The first
   paint often has no lane content.
10. **Store the pan offset per board**, clamp it to the current content, and
    re-apply it when late lanes widen the board.

### Order of work

1. Copy the engine (`board.js`) and its tests; copy the pan and fragment
   components.
2. Author one lane with one named group and one bare tile; get the head, the
   baseline and the 4-unit column right before adding more.
3. Set the six geometry tokens from the measured `geom`; style the tile fields
   you actually print.
4. Add the pan: fades, thumb, wheel, keys, focus ring, no snap.
5. Add the job strip and the empty/error states last; both change the row budget,
   so measure after they mount.

### What is not in this document

The tile kinds are the host app's. This app ships six, and each one's behavior
is documented in the README; here they are only names, so the language table
stays a language:

| Kind | What it is |
| --- | --- |
| service | an app with a port and a lifecycle |
| launcher | a desktop app or browser the board can start |
| action | a job with a log |
| project | a folder plus the app that opens it |
| link | a URL opened in an allowed app |
| aem | a destination from a site registry |

---

## 13. Reference files

| File | Role |
| --- | --- |
| `demo/metro.html` | reference implementation; tokens, engine, markup, lab drawer |
| `docs/metro.md` | this contract |
| `server/layout.json` | the authored lanes, groups and tile refs |
| `server/layout.mjs` | ref resolution, defaults, warnings |
| `src/lib/board.js` | tiers, unit, footprints, packing, coverage |
| `src/lib/layout.js` | client normalization and the types filter |
| `src/lib/panThumb.js` | thumb geometry (width, min 28px, position) |
| `src/lib/panMemory.js` | saved offset: read, clamp, write |
| `src/hooks/useBoardLayout.js` | pan measurement, packing, coverage |
| `src/components/BoardPan.jsx` | pan input, thumb, edge fades |
| `src/components/BoardFragment.jsx` | fragment head, menu, positioned grid |
| `src/components/MetroTile.jsx` | the tile button and its fields |
| `src/components/tiles/*` | the host app's tile kinds |
| `src/views/Board.jsx` | board composition, drawers, job strip |
| `src/Popup.jsx` | the second board: the same engine at 800×600 |
| `src/styles.css` | board, lane, fragment, tile and page rules |
| `README.md` | product docs; the tile kinds and the device tester live there |

The demo accepts deep links, which is how each state above was measured:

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
