# Project instructions

## Layout, grid, and flex

- Any work that sets page width, section width, breakpoints, columns, gutters,
  grid spans, card decks, or responsive layout uses the `layout-grid-helpers`
  skill. Load `.opencode/skills/layout-grid-helpers/SKILL.md` before editing
  layout CSS.
- Design values come from the project's Confluence design-spec page, named by
  the developer. Never invent or copy breakpoint numbers from another project.
  Record the page title, URL, and version in the generated file.
- Generate the CSS with `scripts/generate-layout.mjs`; never retype the measured
  tables, and never hand-edit the config, mapping, contract, matrix, grid, or flex
  blocks. Change the JSON and regenerate.
- The published page and its agent documents come from that same config:
  `--target studio` (page), `--target agents` (`AGENTS.md` with the contract,
  tables, and CSS), `--target llms` (`llms.txt`), plus a verbatim copy of
  `references/layout-helper-full.md` as `REFERENCE.md`. Do not hand-edit them in
  `dist/`.
- Keep the generated order: config, mapping, contract, matrix, grid, item,
  subgrid, flex. The contract must come before the matrix.
- One width class per element, on the element that owns the width. The parent
  must be at least as wide as the widest width the class can take.
- No viewport unit (`vw`, `dvh`, …) may enter the config. Every `--design-*`
  value is a literal px from the design spec.
- A grid reads `--layout-*` only; it carries no media query. Spans and starts
  are breakpoint-keyed custom properties set by the component, not modifier
  classes.
- A flex deck (`--flex-<bp>-count`, `--flex-<bp>-justify`) has the same
  rule: hooks come from the component. Every card carries `.l-flex__item`, and
  `rowGutter` is a separate per-breakpoint value that only the deck reads.
- Re-run the generator's validation after any breakpoint change, and run the
  probe for width, grid, and flex regressions.
