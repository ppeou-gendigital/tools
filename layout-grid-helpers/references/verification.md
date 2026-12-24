# Verification

A width contract is easy to state and easy to break silently. A one-token edit to
a breakpoint shifts every measurement with no error anywhere. Verify by
re-deriving the expected numbers and comparing them with the browser, not by
reading the reference table by eye.

## 1. Generate the expected values

```bash
node scripts/generate-layout.mjs breakpoints.json --target tables
```

The output has four tables:

- the breakpoint table with derived `F`, query, and track width;
- the width matrix, one row per sampled viewport, `width@left` per class;
- the grid table with track width and span widths;
- the flex table with the seven-card count, card width, row pattern, and trailing free space per
  breakpoint.

Never type a cell by hand. If a table is stale, regenerate it.

## 2. Sample the right widths

Sample **viewport** widths. A media query reads `innerWidth`; a percentage reads
`clientWidth`. They differ by one classic scrollbar.

The interesting widths are the handovers. Sample each threshold and the width
immediately below it:

```text
320  360  375  500  767  768  1023  1024  1200  1400  1439  1440  1600  1920  2560
```

The generator adds `F − 1` and `F` for every breakpoint to its own sample set.
On the threshold itself every class agrees, so sampling only there proves
nothing. The width just below is where one layout hands over to the next.

## 3. Assert per cell

For every width class and every sampled width:

1. **Rendered width** equals the generated value.
2. **Left offset** equals the generated value. This proves centring came from
   `margin-inline: auto` and nothing else.
3. **`document.documentElement.scrollWidth ===
   document.documentElement.clientWidth`.** True for all six classes at every
   width now that `static-width`'s floor is clamped to the parent.

Report each cell as `width@left`, for example `1312@56`. Read the offset against
the element's **parent**, so a nested element reports its inset inside its
immediate parent.

## 4. Structural checks

- **Breakpoints agree with the viewport.** For each threshold `F`,
  `matchMedia('(min-width: ' + F + 'px)').matches === (innerWidth >= F)`. The
  right-hand side is `innerWidth`, not `clientWidth`.
- **The gutter does not move the numbers.** Run the matrix twice, once with
  `document.documentElement.style.overflowY = 'scroll'` and once without. Every
  cell must be identical. If a number changes, a viewport unit is in the path or
  `scrollbar-gutter: stable` is missing. This check applies while `scrollbar` is
  above 0: a config with `"scrollbar": 0` describes an overlay platform and
  deliberately emits no gutter rule.
- **Nesting.** Put `fluid-width` inside `static-width` and confirm it measures
  the inner width. If it measures the outer width, the reset is missing.
- **No media query in the class layer.** Grep the sheet between the contract and
  the matrix. There should be none; a breakpoint leaked into the classes.
- **One width class per element.** Zero means an unclassed wrapper; two means a
  `setWidthClass` bug. List the six names; do not match by prefix, because
  `.l-grid` would be counted as a width class.

## 5. Grid checks

Five checks per breakpoint catch everything:

1. computed `grid-template-columns` has exactly `N` tracks;
2. each track equals `(C − (N − 1) × G) / N`;
3. `column-gap` equals `G`;
4. a cell with no hooks is `C` wide (the unset span is a full row);
5. an item with `--grid-<bp>-span: 2` is `2 × track + G` wide.

Then:

- Put a nested grid inside a spanned cell and assert that its cells are **not**
  the outer span.
- Override `--layout-columns` on one wrapper and assert that the count follows the
  override, not the base breakpoint.
- Check every span against every `N`; a span larger than `N` creates implicit
  tracks and sideways scroll.
- Check an explicit start only on breakpoints whose count can hold it.

Both a nested-span leak and an overridden count are invisible in a screenshot.

## 6. Flex checks

Per breakpoint, on a deck of at least `n + 1` cards:

1. the number of cards on the first line equals the live count `n`;
2. every card measures `(C − (n − 1) × G) / n`, within 0.5px;
3. `column-gap` equals `G` and `row-gap` equals `rowGutter` (the same `G` when
   the config omits it);
4. a partial trailing line starts flush left for `start`, flush right for `end`,
   and has equal left and right free space for `center`.

Then:

- **Sparse hooks.** Declare a count only at the base and one later breakpoint and
  assert the breakpoints between them carry the earlier value; the same for
  alignment. This proves the cumulative chain, not just four explicit hooks.
- **Full lines do not assert alignment.** A full trailing line has no free space;
  the check should report the line as full instead of inventing a position.
- **Nesting.** A deck inside an `l-flex__item` must not inherit the outer count.
- **Count versus columns.** A count above `N` must not overflow, but record it as
  a misalignment; the flexible basis clamps the cards, it does not clamp `n`.
- **Separate row gutter.** Change `rowGutter` on one breakpoint and assert only
  `row-gap` moves; the grid's `column-gap` and the subgrid's gap must not.

## 7. The probe

```bash
node scripts/generate-layout.mjs breakpoints.json --target probe --out probe.html
open probe.html
```

The probe embeds the generated CSS and the config in an iframe. It measures
inside the iframe, so you can test any viewport width without resizing the
browser, and it reads the real `innerWidth − clientWidth` scrollbar width instead
of assuming 15px.

- **Measure** runs one width.
- **Run all samples** walks the generated sample set and reports pass/fail per
  width.
- The report shows viewport, visible width, scrollbar, selected breakpoint, and a
  row per width class with expected, actual, delta, and pass.
- The grid section shows track count, gap, bare-cell width, and span width.
- The flex section checks cards per line, card width, row and column gap, and the
  trailing row's left/right edges for the `center`, `mixed`, `end`, and `sparse`
  decks.

A passing probe is necessary, not sufficient. It checks the contract, not the
page's composition. Confirm that each section's direct child carries exactly one
width class, and that the grid sits in a wrapper at least as wide as the tracks
it should fill.

## 8. Regression checklist after a breakpoint change

- [ ] Config rows updated in the JSON, not in the generated CSS.
- [ ] `--target css` rerun and the generated file replaced.
- [ ] `--target tables` rerun; the matrix changed only where expected.
- [ ] `--target probe` run; all samples pass.
- [ ] Span/start hook names still match the breakpoint names; a deleted
      breakpoint leaves no orphaned `--grid-<old>-span` in components.
- [ ] Flex count/alignment hook names match the breakpoint names too, and a
      deleted breakpoint leaves no orphaned `--flex-<old>-count`.
- [ ] The default pass still classes every section child, including content added
      after setup.
- [ ] No `vw`/`dvh` reached the config; the matrix is identical with and without
      a forced scrollbar.
