# Layout grid helper — agent reference

This URL is the agent-readable contract for a small CSS system that sets page
width, divides that width into columns, lets an item span tracks, and wraps
cards into equal-width rows. The page beside it
([`index.html`](./index.html)) is a live editor and preview of the same data;
this file is the part an agent can read and copy.

Canonical URL: <https://ppeou-gendigital.github.io/tools/layout-grid-studio/>

The numbers below come from Worked example — four breakpoints · <https://confluence.example.com/spaces/LAYOUT/pages/000000000/Layout+helpers> · version 1.

Read order: this file, then [`REFERENCE.md`](./REFERENCE.md) for the full
rationale, then [`index.html`](./index.html) to experiment. A short index is at
[`llms.txt`](./llms.txt).

## What it does

One stylesheet gives an element a width that steps by breakpoint, divides that
width into tracks, lets an item span tracks, and wraps cards into equal-width
rows. Every value comes from one row per breakpoint: content width **C**, side
margin **M**, column count **N**, gutter **G**, and an optional row gutter
**RG**. The viewport threshold for a breakpoint is **F = C + 2M**, which is the
design width, not necessarily the viewport column in the spec.

Three layers, and they never blur:

1. **Design** — the spec: literals, declared once in `:root`, never reassigned.
2. **Layout** — one resolved value per property for the current breakpoint.
3. **Hooks** — per-breakpoint grid and flex values a component sets.

## Token names

Every custom property is `--<namespace>-<breakpoint>-<property>`, or
`--<namespace>-<property>` when it is already resolved for the current viewport.
The breakpoint is always the second segment.

| Layer | Namespace | Owns | Example |
|---|---|---|---|
| Design | `design` | the spec: literals, declared once in `:root` | `--design-sm-columns: 2;` |
| Layout | `layout` | what the stylesheet reads, resolved per breakpoint | `--layout-columns: var(--design-sm-columns);` |
| Grid | `grid` | per-element start and span hooks | `--grid-md-span: 2;` |
| Flex | `flex` | per-deck count and alignment hooks | `--flex-md-count: 3;` |

Two rules follow from that shape:

- A suffixed token is a per-breakpoint override. `--grid-md-span: 6` applies
  from the `md` query on, and keeps applying until a later breakpoint overrides
  it.
- An unsuffixed token is the current resolved value: `--layout-columns`,
  `--grid-span`, `--flex-count`, `--flex-justify`.

## Classes

| Class | Role |
|---|---|
| `.l-static-width` | fixed content width, centred |
| `.l-fluid-width` | content width with fluid side margins |
| `.l-full-width` | the section width, C + 2M |
| `.l-static-bleed` | content plus its margins |
| `.l-fluid-bleed` | edge to edge on laptops, capped on wide screens |
| `.l-full-bleed` | always edge to edge |
| `.l-grid` | the grid container (N tracks) |
| `.l-grid__cell` | one grid item |
| `.l-grid__subgrid` | an item that is also a grid, exposing the parent's tracks |
| `.l-flex` | the equal-width card deck |
| `.l-flex__item` | one card in the deck |
| `.l-flex--start` | trailing-row alignment: start |
| `.l-flex--center` | trailing-row alignment: centre |
| `.l-flex--end` | trailing-row alignment: end |

Rules that are easy to get wrong:

- One width class per element, on the element that owns the width. The parent
  must be at least as wide as the widest width the class can take.
- A grid reads `--layout-*` only and carries no media query. Spans and starts
  are breakpoint hooks set by the component, not modifier classes.
- A flex deck takes count and alignment as hooks on the deck. Every card carries
  the item class, and the deck's row gap is `--layout-row-gutter`.
- A subgrid's children span one track unless told otherwise; the parent's span
  is not inherited on purpose.

## The measured example

Scrollbar: 15px · Queries: 3 · Caps: C 1312, M 64, F 1440

## Breakpoints

| Breakpoint | `@media` | C | M | N | G | RG | F = C + 2M | Track |
|---|---|---|---|---|---|---|---|---|
| SM (`sm`) | base — no query | 343 | 16 | 2 | 12 | 12 | **375** | 165.5 |
| MD (`md`) | `min-width: 768px` | 704 | 32 | 6 | 16 | 16 | **768** | 104 |
| LG (`lg`) | `min-width: 1024px` | 936 | 44 | 12 | 24 | 24 | **1024** | 56 |
| XL (`xl`) | `min-width: 1440px` | 1312 | 64 | 12 | 32 | 32 | **1440** | 80 |

## Width matrix

Every cell is `width@left` in px, measured against the section. A **viewport** width selects the breakpoint; the visible width is `viewport − scrollbar`.

| Viewport | static-width | fluid-width | full-width | static-bleed | fluid-bleed | full-bleed |
|---|---|---|---|---|---|---|
| 320 | 305@0 | 273@16 | 273@16 | 305@0 | 305@0 | 305@0 |
| 360 | 343@1 | 313@16 | 313@16 | 345@0 | 345@0 | 345@0 |
| 374 | 343@8 | 327@16 | 327@16 | 359@0 | 359@0 | 359@0 |
| 375 (SM) | 343@8.5 | 328@16 | 328@16 | 360@0 | 360@0 | 360@0 |
| 500 | 343@71 | 453@16 | 453@16 | 375@55 | 485@0 | 485@0 |
| 767 | 343@204.5 | 720@16 | 720@16 | 375@188.5 | 752@0 | 752@0 |
| 768 (MD) | 704@24.5 | 689@32 | 689@32 | 753@0 | 753@0 | 753@0 |
| 1023 | 704@152 | 944@32 | 944@32 | 768@120 | 1008@0 | 1008@0 |
| 1024 (LG) | 936@36.5 | 921@44 | 921@44 | 1009@0 | 1009@0 | 1009@0 |
| 1200 | 936@124.5 | 1097@44 | 1097@44 | 1024@80.5 | 1185@0 | 1185@0 |
| 1400 | 936@224.5 | 1297@44 | 1297@44 | 1024@180.5 | 1385@0 | 1385@0 |
| 1439 | 936@244 | 1312@56 | 1336@44 | 1024@200 | 1424@0 | 1424@0 |
| 1440 (XL) | 1312@56.5 | 1297@64 | 1297@64 | 1425@0 | 1425@0 | 1425@0 |
| 1600 | 1312@136.5 | 1312@136.5 | 1457@64 | 1440@72.5 | 1440@72.5 | 1585@0 |
| 1920 | 1312@296.5 | 1312@296.5 | 1777@64 | 1440@232.5 | 1440@232.5 | 1905@0 |
| 2560 | 1312@616.5 | 1312@616.5 | 2417@64 | 1440@552.5 | 1440@552.5 | 2545@0 |

## Grid

`track = (C − (N − 1) × G) / N`, `span n = n × track + (n − 1) × G`.

| Breakpoint | N | G | Track | span 2 | span 3 | Full row |
|---|---|---|---|---|---|---|
| SM (`sm`) | 2 | 12 | 165.5 | 343 | — | 343 |
| MD (`md`) | 6 | 16 | 104 | 224 | 344 | 704 |
| LG (`lg`) | 12 | 24 | 56 | 136 | 216 | 936 |
| XL (`xl`) | 12 | 32 | 80 | 192 | 304 | 1312 |

Sample the threshold and the width immediately below it. On the threshold every class agrees, so it proves nothing on its own.

## Flex (7-card sample)

`item = (C − (n − 1) × G) / n`, `row gap = RG`. Counts follow a 2 · 3 · 3 · 4 ramp, capped at `N`; `free` is the unused space on a partial trailing row (`—` when that row is full, so alignment has no visible effect).

| Breakpoint | n | RG | Item | 7 cards | Last row | Free |
|---|---|---|---|---|---|---|
| SM (`sm`) | 2 | 12 | 165.5 | 2 + 2 + 2 + 1 | 1 | 177.5 |
| MD (`md`) | 3 | 16 | 224 | 3 + 3 + 1 | 1 | 480 |
| LG (`lg`) | 3 | 24 | 296 | 3 + 3 + 1 | 1 | 640 |
| XL (`xl`) | 4 | 32 | 304 | 4 + 3 | 3 | 336 |

## Invariants (do not break these)

- No viewport unit (`vw`, `dvh`, …) in the design values. Every design value is
  a literal px from the spec.
- Never hand-edit a generated block. Change the JSON and regenerate.
- Keep the generated order: design, mapping, contract, matrix, grid, item,
  subgrid, flex. The contract must come before the matrix.
- The base breakpoint never becomes a `@media` query.
- The caps (`--layout-content-width-max`, `--layout-side-margin-max`) are
  constants declared at the base, not inside the last query.
- A nested grid or deck resets its hooks. Do not rely on inheritance from a
  parent.

## The generated stylesheet

This is the complete output for the example config. Copy it as-is, or
regenerate it from your own numbers.

```css
/* ==========================================================================
   Layout helpers — generated file, do not edit by hand.
   Source: Worked example — four breakpoints <https://confluence.example.com/spaces/LAYOUT/pages/000000000/Layout+helpers>, version 1
   Generated by layout-grid-helpers/scripts/generate-layout.mjs
   Breakpoints: sm 343/16/2/12 (F 375) · md 704/32/6/16 (F 768) · lg 936/44/12/24 (F 1024) · xl 1312/64/12/32 (F 1440)
   Regenerate from the JSON; never edit this file.
   ========================================================================== */

/* Reserve the classic scrollbar so clientWidth is viewport − s from the first paint. */
html { scrollbar-gutter: stable; }

/* design — the spec, declared once in :root. Never reassigned. */
:root {
  --design-sm-content-width: 343px;
  --design-sm-side-margin: 16px;
  --design-sm-columns: 2;
  --design-sm-gutter: 12px;
  --design-sm-row-gutter: 12px;

  --design-md-content-width: 704px;
  --design-md-side-margin: 32px;
  --design-md-columns: 6;
  --design-md-gutter: 16px;
  --design-md-row-gutter: 16px;

  --design-lg-content-width: 936px;
  --design-lg-side-margin: 44px;
  --design-lg-columns: 12;
  --design-lg-gutter: 24px;
  --design-lg-row-gutter: 24px;

  --design-xl-content-width: 1312px;
  --design-xl-side-margin: 64px;
  --design-xl-columns: 12;
  --design-xl-gutter: 32px;
  --design-xl-row-gutter: 32px;
}

/* layout — what the stylesheet reads, resolved for the current breakpoint. */
:root {
  --layout-content-width: var(--design-sm-content-width);
  --layout-side-margin: var(--design-sm-side-margin);
  --layout-columns: var(--design-sm-columns);
  --layout-gutter: var(--design-sm-gutter);
  --layout-row-gutter: var(--design-sm-row-gutter);

  /* constants: the caps the fluid classes converge on */
  --layout-content-width-max: var(--design-xl-content-width);
  --layout-side-margin-max: var(--design-xl-side-margin);
}

@media (min-width: 768px) {
  :root {
    --layout-content-width: var(--design-md-content-width);
    --layout-side-margin: var(--design-md-side-margin);
    --layout-columns: var(--design-md-columns);
    --layout-gutter: var(--design-md-gutter);
    --layout-row-gutter: var(--design-md-row-gutter);
  }
}

@media (min-width: 1024px) {
  :root {
    --layout-content-width: var(--design-lg-content-width);
    --layout-side-margin: var(--design-lg-side-margin);
    --layout-columns: var(--design-lg-columns);
    --layout-gutter: var(--design-lg-gutter);
    --layout-row-gutter: var(--design-lg-row-gutter);
  }
}

@media (min-width: 1440px) {
  :root {
    --layout-content-width: var(--design-xl-content-width);
    --layout-side-margin: var(--design-xl-side-margin);
    --layout-columns: var(--design-xl-columns);
    --layout-gutter: var(--design-xl-gutter);
    --layout-row-gutter: var(--design-xl-row-gutter);
  }
}

/* contract — the mechanics shared by all six width classes */
.l-static-width,
.l-fluid-width,
.l-full-width,
.l-static-bleed,
.l-fluid-bleed,
.l-full-bleed {
  --layout-width-min: auto;   /* reset — custom properties inherit, min/max-inline-size do not */
  --layout-width-max: none;
  box-sizing: border-box;
  inline-size: 100%;
  min-inline-size: var(--layout-width-min);
  max-inline-size: var(--layout-width-max);
  margin-inline: auto;
  padding-inline: 0;
}

/* matrix — one class, one row of bounds */
.l-static-width {
  /* the only class with a floor: below C it gives up its fixed width rather than overflow */
  --layout-width-min: min(var(--layout-content-width), 100%);
  --layout-width-max: var(--layout-content-width);
}

.l-fluid-width {
  --layout-width-max: min(calc(100% - 2 * var(--layout-side-margin)), var(--layout-content-width-max));
}

.l-full-width {
  --layout-width-max: calc(100% - 2 * var(--layout-side-margin));
}

.l-static-bleed {
  --layout-width-max: calc(var(--layout-content-width) + 2 * var(--layout-side-margin));
}

.l-fluid-bleed {
  --layout-width-max: min(100%, calc(var(--layout-content-width-max) + 2 * var(--layout-side-margin-max)));
}

.l-full-bleed {
  --layout-width-max: none;
}

/* grid — no media query: it reads the mapping block */
.l-grid {
  /* reset, not default — custom properties inherit, so without this a nested grid would
     take its ancestor cell's span */
  --grid-sm-start: initial;
  --grid-md-start: initial;
  --grid-lg-start: initial;
  --grid-xl-start: initial;
  --grid-sm-span: initial;
  --grid-md-span: initial;
  --grid-lg-span: initial;
  --grid-xl-span: initial;

  /* what an unset span means: the breakpoint's whole count, so a bare cell takes the row.
     A subgrid re-points this for its children. */
  --grid-span: var(--layout-columns);

  display: grid;
  grid-template-columns: repeat(var(--layout-columns), minmax(0, 1fr));
  column-gap: var(--layout-gutter);
}

/* item — one block per breakpoint after the base */
.l-grid__cell,
.l-grid__subgrid {
  min-inline-size: 0;
  grid-column: var(--grid-sm-start, auto) / span var(--grid-sm-span, var(--grid-span));
}

@media (min-width: 768px) {
  .l-grid__cell,
  .l-grid__subgrid {
    grid-column: var(--grid-md-start, auto) / span var(--grid-md-span, var(--grid-span));
  }
}

@media (min-width: 1024px) {
  .l-grid__cell,
  .l-grid__subgrid {
    grid-column: var(--grid-lg-start, auto) / span var(--grid-lg-span, var(--grid-span));
  }
}

@media (min-width: 1440px) {
  .l-grid__cell,
  .l-grid__subgrid {
    grid-column: var(--grid-xl-start, auto) / span var(--grid-xl-span, var(--grid-span));
  }
}

/* subgrid — an item that is also a grid, exposing its parent's tracks */
.l-grid__subgrid {
  display: grid;
  grid-template-columns: subgrid;
  row-gap: var(--layout-gutter);
}

/* its children divide the tracks it spans, so an unset span there is one track */
.l-grid__subgrid > * {
  --grid-span: 1;
}

/* flex — equal-width items, a per-breakpoint count, and a trailing-row alignment */
.l-flex {
  /* reset, not default — a nested deck does not inherit its parent's count or alignment */
  --flex-sm-count: initial;
  --flex-md-count: initial;
  --flex-lg-count: initial;
  --flex-xl-count: initial;
  --flex-sm-justify: initial;
  --flex-md-justify: initial;
  --flex-lg-justify: initial;
  --flex-xl-justify: initial;

  --flex-count: var(--flex-sm-count, 1);
  --flex-justify: var(--flex-sm-justify, start);

  display: flex;
  flex-wrap: wrap;
  row-gap: var(--layout-row-gutter);
  column-gap: var(--layout-gutter);
  justify-content: var(--flex-justify);
}

@media (min-width: 768px) {
  .l-flex {
    --flex-count: var(--flex-md-count, var(--flex-sm-count, 1));
    --flex-justify: var(--flex-md-justify, var(--flex-sm-justify, start));
  }
}

@media (min-width: 1024px) {
  .l-flex {
    --flex-count: var(--flex-lg-count, var(--flex-md-count, var(--flex-sm-count, 1)));
    --flex-justify: var(--flex-lg-justify, var(--flex-md-justify, var(--flex-sm-justify, start)));
  }
}

@media (min-width: 1440px) {
  .l-flex {
    --flex-count: var(--flex-xl-count, var(--flex-lg-count, var(--flex-md-count, var(--flex-sm-count, 1))));
    --flex-justify: var(--flex-xl-justify, var(--flex-lg-justify, var(--flex-md-justify, var(--flex-sm-justify, start))));
  }
}

/* item — one basis for every card. The 0.02px reserve absorbs subpixel rounding, so
   the nth card cannot wrap on a full line; it is far below the 0.5px tolerance. */
.l-flex > .l-flex__item {
  box-sizing: border-box;
  min-inline-size: 0;
  flex: 0 1 calc((100% - (var(--flex-count) - 1) * var(--layout-gutter)) / var(--flex-count) - 0.02px);
}

/* alignment — the class sets the base hook; later breakpoints inherit it, and a
   per-breakpoint hook overrides it from that breakpoint on. */
.l-flex--start { --flex-sm-justify: start; }
.l-flex--center { --flex-sm-justify: center; }
.l-flex--end { --flex-sm-justify: end; }

```

## Regenerate

```sh
node layout-grid-helpers/scripts/generate-layout.mjs \
  layout-grid-helpers/templates/breakpoints.example.json \
  --target css
```

Targets: `css`, `tables`, `json`, `probe`, `studio`, `agents`, `llms`.

The numbers on this page are the example config. A real project replaces them
with its own design spec — the Confluence page title, URL, and version go in
`source` — and regenerates. Never copy another project's breakpoints.
