# Layout grid helper — agent reference

This URL is the agent-readable contract for a small CSS system that sets page
width, divides that width into columns, lets an item span tracks, and wraps
cards into equal-width rows. The page beside it
([`index.html`](./index.html)) is a live editor and preview of the same data;
this file is the part an agent can read and copy.

Canonical URL: <https://ppeou-gendigital.github.io/tools/layout-grid-studio/>

__AGENTS_SOURCE__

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

__AGENTS_NAMESPACES__

Two rules follow from that shape:

- A suffixed token is a per-breakpoint override. `--__NS_GRID__-__BP_SECOND__-span: 6` applies
  from the `__BP_SECOND__` query on, and keeps applying until a later breakpoint overrides
  it.
- An unsuffixed token is the current resolved value: `--__NS_LAYOUT__-columns`,
  `--__NS_GRID__-span`, `--__NS_FLEX__-count`, `--__NS_FLEX__-justify`.

## Classes

__AGENTS_CLASSES__

Rules that are easy to get wrong:

- One width class per element, on the element that owns the width. The parent
  must be at least as wide as the widest width the class can take.
- A grid reads `--__NS_LAYOUT__-*` only and carries no media query. Spans and starts
  are breakpoint hooks set by the component, not modifier classes.
- A flex deck takes count and alignment as hooks on the deck. Every card carries
  the item class, and the deck's row gap is `--__NS_LAYOUT__-row-gutter`.
- A subgrid's children span one track unless told otherwise; the parent's span
  is not inherited on purpose.

## The measured example

__AGENTS_TABLES__

## Invariants (do not break these)

- No viewport unit (`vw`, `dvh`, …) in the design values. Every design value is
  a literal px from the spec.
- Never hand-edit a generated block. Change the JSON and regenerate.
- Keep the generated order: design, mapping, contract, matrix, grid, item,
  subgrid, flex. The contract must come before the matrix.
- The base breakpoint never becomes a `@media` query.
- The caps (`--__NS_LAYOUT__-content-width-max`, `--__NS_LAYOUT__-side-margin-max`) are
  constants declared at the base, not inside the last query.
- A nested grid or deck resets its hooks. Do not rely on inheritance from a
  parent.

## The generated stylesheet

This is the complete output for the example config. Copy it as-is, or
regenerate it from your own numbers.

```css
__AGENTS_CSS__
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
