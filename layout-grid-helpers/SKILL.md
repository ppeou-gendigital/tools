---
name: Layout Grid Helpers
description: Build, adapt, and verify the two-layer width and grid layout system from a Confluence design spec. Use when a task involves page or section width, breakpoints, responsive columns, gutters, grid spans, bleeds, or composing layout helper classes for a project's own conventions.
---

# Layout grid helpers

A two-layer layout system: **width classes** decide how wide an element is, and
**the grid** divides that width into the design's columns. Both read the same
CSS variables and the same breakpoint table, so a width and its columns cannot
disagree.

The developer supplies one row per breakpoint. Everything else is generated.
The operational rules live in `references/layout-system.md`; read it before
generating. `references/layout-helper-full.md` is the complete source document
for rationale and measured numbers.

## Workflow

### 1. Read the source of truth

Ask the developer for the **Confluence design-spec page** (URL or page id) that
holds this project's breakpoints and columns. Read it with the Confluence tool
available in the session. The tool may be namespaced; for example:

```text
atlassian-confluence-dc.confluence_getContent({ contentId: "<id>", bodyMode: "text" })
confluence_getContent({ contentId: "<id>", bodyMode: "text" })
```

Use `bodyMode: "storage"` when the table structure is lost in text. If no
Confluence tool is available, ask the developer to paste the table or a local
export. Do not proceed on guessed values.

Parse the page with `references/intake-and-conventions.md`. The required inputs
per breakpoint are **C** (content width), **M** (side margin), **N** (column
count), and **G** (gutter). If the page supplies `F` and only one of `C`/`M`,
derive the third and say so. If two numbers disagree, stop and ask.

### 2. Confirm the conventions

The names in the document are conventions, not contract. Ask, and record the
answers in the config:

- class prefix (`l-`, `ds-`, `nl-`, …);
- breakpoint names (`sm/md/lg/xl`, or `mobile/tablet/desktop`, or the team's own);
- variable prefixes (`--layout-*` / `--grid-*` by default);
- target stylesheet and architecture (EDS, vanilla, Sass, CSS Modules, Tailwind);
- whether the page needs the grid or only the width classes.

Framework-specific landing instructions are in
`references/intake-and-conventions.md`.

### 3. Write the config, then generate

Copy `templates/breakpoints.example.json` and fill in the real rows. Keep the
`source` block so the generated file records where the numbers came from.

```bash
node scripts/generate-layout.mjs breakpoints.json --target css --out layout.css
node scripts/generate-layout.mjs breakpoints.json --target tables
node scripts/generate-layout.mjs breakpoints.json --target probe --out probe.html
node scripts/generate-layout.mjs breakpoints.json --target studio --out layout-studio.html
```

The generator validates the rows, derives `F = C + 2M`, emits `N − 1` media
queries, declares the caps from the largest breakpoint, and prints the contract
and matrix in the required order. Fix errors in the JSON, never in the output.

`--target studio` writes one self-contained page with the config as an editor
and a live preview at any viewport. It inlines the same core the CLI uses, so
the preview cannot drift from the generated CSS. The page opens preview-first:
viewport controls sit in a black capsule that floats over the stage, and the
editor is behind a floating configuration button. Neither reserves page space,
so the preview never resizes when they open. The view layer is a prebuilt React 19 + Mantine 9
bundle (`templates/studio.bundle.js`); its source lives in `studio/` and is
rebuilt only when the UI changes. Use the studio to agree on values with a
designer; the JSON remains the source of truth.

### 4. Land the CSS

Put the generated stylesheet **above every component** and keep the block order.
Apply the default width pass from the architecture's adapter (for EDS, the
`decorate` helper and default pass in `references/intake-and-conventions.md`).

### 5. Compose the page

Use the decision table in `references/layout-system.md` to choose:

- the one width class an element carries;
- whether the grid is warranted (alignment) or a component-local `auto-fit`
  grid is simpler;
- the per-breakpoint span and start hooks;
- subgrid versus a plain nested grid.

Apply classes to the element that owns the width: the section's direct child,
never one level deeper. An unclassed wrapper is edge-to-edge; that is the one
failure mode the default pass exists to catch.

### 6. Verify

Run the probe (`--target probe`) and check the current viewport, then the sampled
widths. Follow `references/verification.md`. At minimum, assert:

- every width class reads its generated `width@left`;
- `scrollWidth === clientWidth` at every sample;
- `matchMedia('(min-width: <F>px)')` agrees with the breakpoint arithmetic;
- the grid has exactly `N` tracks, the right gap, a full-row bare cell, and a
  correct span-2 cell;
- a nested grid does not inherit the outer span.

Report the source page, the conventions chosen, the files written, and the
verification result.

## Hard rules

- **Generate, do not retype.** The measured tables are derived from the rows.
  A one-token edit to a breakpoint shifts every measurement silently.
- **No viewport units in config.** `vw`, `dvh`, and friends make the breakpoint a
  function of the scrollbar or toolbar.
- **Contract before matrix.** Both selectors have the same specificity, so
  source order decides. Reversed, every width becomes full-bleed with no error.
- **One width class per element.** The class belongs on the element whose parent
  is at least as wide as the widest width it can take.
- **The grid divides; it does not widen.** Do not put a width class and a grid on
  the same element unless the wider tracks are the intent.
- **Bleeds carry no padding.** The content inside owns its inset.
- **Spans are track counts, not ratios.** Check a span against each breakpoint's
  `N`; a larger span creates implicit tracks and sideways scroll.
- **A wrapping grid has no row gap.** Add `row-gap` from the block's own class.

## Files

- `references/layout-system.md` — condensed rules, canonical blocks, composition.
- `references/intake-and-conventions.md` — Confluence extraction, validation,
  naming, and framework adapters.
- `references/verification.md` — sampled widths and the probe.
- `references/layout-helper-full.md` — the complete source document.
- `scripts/layout-core.mjs` — shared validation, derived values, and CSS.
- `scripts/generate-layout.mjs` — CLI wrapper (css, tables, json, probe, studio).
- `templates/breakpoints.example.json` — config shape.
- `templates/probe.html` — probe template (the generator fills it).
- `templates/studio.html` — page shell the generator fills.
- `templates/studio.bundle.js`, `studio.bundle.css` — prebuilt studio view
  (React + Mantine); regenerate from `studio/` when the UI changes.
