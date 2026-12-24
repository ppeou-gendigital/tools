# Layout studio — React source

The studio page that `--target studio` emits is one self-contained HTML file.
Its view layer is built here with the same stack as the AEM Jump extension:
React 19, Mantine 9, Tabler icons, Vite.

```sh
npm install
npm run dev      # http://localhost:5173
npm run build    # writes ../layout-grid-helpers/templates/studio.bundle.*
npm run check    # fails if the committed bundle no longer matches src/
```

## Why a build step

- `file://` blocks ES module imports, so the page needs one classic script.
  Vite's lib mode emits a single IIFE; `build.mjs` writes it next to the
  stylesheet and refuses source maps or a stray `import`/`export`.
- JSX needs a compiler. The extension uses `@vitejs/plugin-react`; so does this.
- The bundle is committed because the generated page must stay
  zero-dependency. `node_modules` never ships with the skill.

## What is (and is not) bundled

The bundle has no copy of `layout-core.mjs`. The generator inlines the core as a
classic script first; the bundle reads `window.LayoutCore`. So the preview and
the CLI compute from the same file, and editing the core needs no rebuild of the
UI. Only view changes require `npm run build`.

`main.jsx` imports `@mantine/core/styles.css` in full. That is ~367KB of CSS
inside the page, plus ~445KB of script. Freely acceptable for a local file; if
size ever matters, Mantine 9 exports per-component stylesheets under
`@mantine/core/styles/*.css`.

## Dev harness

`index.html` loads `src/dev-harness.js`, which imports `layout-core.mjs` and
`templates/breakpoints.example.json` from the skill folder and publishes the two
globals the generated page provides as inline scripts
(`window.LayoutCore`, `#studio-config`). `vite.config.js` allows the parent
directory so Vite can serve them.

## Page chrome

The page is preview-first. There is no header or permanent editor column:

- The viewport controls live in a black capsule docked to the bottom edge
  (`PreviewIsland`): breakpoint, slider, pixel input, preset widths, and the
  measured `scrollbar · visible` pair. It collapses to a compact pill and floats
  over the stage, expanding upward, so the top of the frame — the title and the
  first helper samples — is never covered; expanded, it floats over the lower
  rows, and the demo's trailing filler lets the last row scroll clear. Opening
  or collapsing it never moves the preview.
- The frame emulates the scrollbar the config declares (`preview.js`): while
  `options.includeScrollbarGutter` is on and `scrollbar` is above 0 it gets a
  classic scrollbar of exactly that width, styled so the reserved band is
  visible; at 0 or with the option off the frame is the full viewport. Styling
  `::-webkit-scrollbar` is what makes this work on platforms that overlay their
  scrollbars. These rules live in the preview document only — the generated
  stylesheet never carries them — so a scrollbar change rebuilds the frame even
  when the CSS is unchanged.
- The floating button at the bottom-right opens a 440px config card
  (`ConfigPanel`) over the stage. The panel is non-modal — no overlay, no focus
  trap — so the viewport controls stay usable while editing, and opening it
  never resizes the preview. On desktop it is inset 12px from the viewport
  edges; below 1100px it becomes a near-full-width card, hides the button (the
  island's status chip opens the same panel), and covers the island.
- The closed config button (shown from 1100px up) carries the validation state:
  red count for errors, yellow dot for warnings. Narrower windows open the panel
  from the island's status chip instead.
- Every measured node shows its rendered width next to its label
  (`static-width · 1312px`, `1/3 · 296px`). `PreviewPane` measures the live
  frame after each resize and config rebuild, and writes the number into the
  node; the frame itself stays script-free, so the measurement reflects the
  generated CSS. This covers the width-class wrappers, grid cells, and subgrid
  children, where `span 2` reports two tracks plus the gap. The same pass reads
  `innerWidth − clientWidth` off the frame and reports the island's readout, so
  the printed scrollbar and visible width are measured rather than recomputed
  from the config.
- The page is four numbered sections. Each section sits in its own tinted band
  with a coloured number chip and top rule; helper rows inside a section are
  separated by whitespace and labelled above their grid, so sections and
  sub-sections stay distinct while scrolling without boxing each row. Each
  section also has a one-line deck:
  1. **six width classes** — six plain boxes, one per helper, each reporting its
     resolved width.
  2. **grids per width class** — six sub-sections, one per helper. The helper
     owns the width and each grid only divides it. Every sub-section repeats the
     same captioned cases:
     - the helper's uneven mix — `4 + 3 + 5`, `5 + 7`, `2 + 4 + 6`,
       `3 + 3 + 6`, `1 + 3 + 8`, `4 + 8` — with spans derived from the live
       column count: floor each share, then give the leftover tracks to the
       largest remainders. Each cell is labelled with its live `span N`, and
       the caption closes with the live total, so at 6 columns `4 + 3 + 5`
       reads `2 + 1 + 3 = 6 cols`; at 2 each cell takes one track and the
       extra cell wraps to a second line.
     - a bare cell spanning the full row, then three `1/3` cells;
     - `1/3` + `2/3` (clamped where the tracks cannot hold it);
     - `offset 1` filling the rest (start 2);
     - a `1/3` cell pinned to the last column (`start = columns − span + 1`);
     - four cards that go 2-up, 3-up, 4-up as breakpoints add tracks;
     - `5/12` + `5/12` starting in column 2: the pair takes ten tracks and
       leaves columns 1 and 12 empty at 12 columns (at 6 columns it becomes
       `2/6` + `2/6` from column 2, and at 2 columns the two cells fill the
       row as `1/2` + `1/2`).

     A final safety and density row shows a declared `span 20` clamping to the
     last track, and one cell per track. The density row hides the cells past
     the live column count, so it reads 12, 6, and 2 cells rather than wrapping.
     Each row's grids sit inside that row's width class — no element is both a
     width class and a grid. Every case gets its own grid, so the pairing and
     offsets survive the 2-column breakpoint instead of interleaving.
  3. **wrapper compositions** — four layered rows, crossing each bleed with each
     content width:
     - `fluid-bleed` band → `fluid-width` child
     - `fluid-bleed` band → `static-width` child
     - `full-bleed` band → `fluid-width` child
     - `full-bleed` band → `static-width` child

     The band is the background and reaches the frame edges; the child holds the
     grid on its own column, with a different background. Both widths are
     measured in each row, so the bleed is shown owning the background while
     the child owns the content width.
  4. **subgrid** — six rows, one per width class, so every helper is shown with
     a grid inside a grid. The three subgrid behaviours repeat across the
     content and bleed helpers:
     - a half-row subgrid with two span-1 children, then a cell filling the
       rest;
     - a full-row subgrid whose three children keep their own `3-3-6` spans;
     - children that clear the inherited span, so the generated fallback gives
       each one track.

  Faint stripes behind each grid are the tracks: the demo stylesheet builds them
  from the same `--columns` and `--gutter` the grid reads, so empty tracks stay
  visible in the offset and pinned rows. A span declared on the subgrid is
  inherited, so children either state their own span or clear the inherited
  breakpoint variables; the generated child rule only covers children that
  resolve to the fallback.
- At a breakpoint's exact design width the content classes converge
  (`static`/`fluid`/`full` agree, and the bleeds meet the viewport). Slide the
  frame to a width between breakpoints — 1200 or 900 — to separate all the
  widths.

### Breakpoint editor

The card is a compact list; the open row is the editor:

- Rows share one divided list instead of separate cards. Each summary shows the
  index, `name · label`, its role (`base` or `≥ 768px`), then `frame` and
  `track` with the column count and gutter. Issue counts appear in the summary
  and in the header, and an invalid row turns red while collapsed.
- Clicking a row opens it and closes any other row, so only one editor is
  visible at a time. The opened row scrolls clear of the sticky footer.
  Name/Label sit above a 2×2 field group: C/M over the derived `frame`, N/G over
  `track`, so each formula reads top to bottom.
- The row that owns the current preview width is tinted orange and its number
  badge turns orange; the header badge reads `preview <width>px`. It is not
  expanded automatically, so the current state stays visible at a glance.
- Move up/down reveal on hover, focus, or while the row is open (always visible
  on touch). Add creates a row and expands it.
- Delete asks `Remove <name>?` inline in the open row. Escape dismisses that
  confirmation without closing the panel; Revert confirms in a popover above
  the footer.
- The info button opens a legend for C/M/N/G, `F = C + 2M`, and
  `Track = (C − (N − 1)G) / N`. C, M and G inputs carry a `px` suffix.
- Add and Revert stay reachable in a sticky footer while the list scrolls.

## Layout of the source

| File | Role |
|---|---|
| `src/App.jsx` | shell: floating island, stage, config card, button |
| `src/state.js` | `prepare`, reducer, issue→field mapping, source line |
| `src/usePreview.js` | viewport state, frame rebuild guard, active bp, presets |
| `src/core.js` | `getCore()` / `readConfig()` — the two page globals |
| `src/preview.js` | demo stylesheet, demo body, iframe document |
| `src/components/PreviewIsland.jsx` | bottom capsule: breakpoint, slider, presets |
| `src/components/ConfigPanel.jsx` | floating card hosting the editor cards |
| `src/components/PreviewPane.jsx` | measured stage only |
| `src/components/` | Source, Conventions, Breakpoints, row, issues |
| `src/theme.js` | extension theme + NumberInput/Button defaults |
| `src/studio.css` | app shell, island, floating card, stage, button |
