# Layout helpers

A layout system for page width, in-section columns, and equal-width card decks. All three read the
same CSS variables and the same breakpoint table, so a width and its columns can never disagree.

- **Width classes** decide how wide an element is. There are six, and you add them by hand.
  `.l-fluid-width` is the default and is applied once, at setup.
- **The grid** (`.l-grid` and its items) divides that width into the design's columns.
- **The flex deck** (`.l-flex` and its items) divides that width into a designed number of equal
  cards, with a trailing row that can align.

All three share one mapping block, so none hard-codes a breakpoint count. N breakpoints
produce N − 1 media queries, and they appear in only three places: the mapping block, the grid's
item rule, and the flex deck.

You supply one row per breakpoint: content width, side margin, column count, gutter, and optionally
a row gutter. Everything else here is copy-paste. The measured tables are generated from those rows,
so never retype one by hand.

> **Heads up:** a breakpoint is a media query, and a media query counts the classic scrollbar while a
> percentage does not. Every width in this document is therefore a **viewport** width, and the
> visible width is 15px narrower on Windows and Linux, where the scrollbar takes space.
> `html { scrollbar-gutter: stable }` holds that space from the first paint, so the number never
> changes mid-scroll. On platforms where scrollbars overlay (macOS by default, ChromeOS, Android)
> there is no gutter, the two widths coincide, and every uncapped width reads 15px wider.

## Contents

**Width classes**

1. How it works
2. When to use it
3. Breakpoints
4. The six width classes
5. Applying a width class
6. Reference values
7. Changing breakpoints
8. Verifying your setup
9. Things to know

**The grid**

10. The grid
11. Spans and starts
12. Subgrid
13. Placement
14. Grid gotchas

**The flex deck**

15. Flex decks

**Appendix**

- Reference implementation
- CSS variables reference

## Quick start

The whole setup is four steps and about fifteen minutes.

1. Write one row per breakpoint: content width, side margin, column count and gutter.
2. Paste the config and mapping blocks and fill in your numbers. N breakpoints produce N − 1 media
   queries.
3. Paste the contract and matrix untouched, then give each section a class. No width is inherited,
   so nothing has to be overridden. The default is `.l-fluid-width`.
4. If a section needs several columns, add the grid. It reads the same mapping block and adds no
   media query.

## Browser support

| Layer | Needs | Minimum |
|---|---|---|
| Width classes | logical properties (`inline-size`, `max-inline-size`, `margin-inline`, `padding-inline`), `min()`, `calc()` | Chrome 87, Safari 14.1, Firefox 75 |
| Grid | the same, plus `repeat(var(--n), …)` | Chrome 87, Safari 14.1, Firefox 75 |
| Subgrid | `grid-template-columns: subgrid` | Chrome 117, Safari 16, Firefox 71 |
| Dynamic height units | `svh`, `lvh`, `dvh`, only if you size by viewport height | Chrome 108, Safari 15.4, Firefox 101 |

If a page sizes a section with those units, Safari 15.4 is the real minimum, not 14.1.

The examples use `min-width`, the most widely supported form. `@media (width >= 768px)` means the
same thing from Chrome 104, Safari 16.4 and Firefox 102. Do not mix the two in one stylesheet: an
older engine drops a range query entirely, so the mapping block would silently stay at its base
values.

---

## 1. How it works

The system has two axes and three options along each, which gives six classes.

| | **static** — fixed inside a breakpoint | **fluid** — follows the screen up to a cap | **full** — never caps |
|---|---|---|---|
| **width** — the element's width is the content width (`C`), so its background stops where its content stops | `C` | `min(100% − 2M, C_max)` | `100% − 2M` |
| **bleed** — the side margins are included in the element's width, so it reaches past the content area and carries no padding of its own | `C + 2M` | `min(100%, C_max + 2M_max)` | `none` |

Terms used throughout:

- `F` — the **design width**: the viewport width a breakpoint was designed at.
- `C` — the **content width**: `F − 2M`, the space content may occupy.
- `M` — the **side margin**: the space between the content width and the screen edge.
- `N` — the **column count**: how many tracks the grid divides the content width into.
- `G` — the **gutter**: the space between two tracks, set by `--layout-gutter`.
- `C_max` and `M_max` — the same two values in the largest breakpoint, declared once.
- `100%` always means the parent's width, which is the visible width. That is why placement matters.

`static` keeps the same width inside a breakpoint. `fluid` grows with the screen until it reaches the
design maximum. `full` grows with no cap. `width` leaves the side margin outside the element; `bleed`
includes both side margins in the element's width, so a bleed element is exactly two margins wider
than its width equivalent — except below the smallest design width, where it clamps.

`.l-static-bleed` is the exception: a bleed that is not edge-to-edge. Its width is the design width,
so inside a breakpoint it is inset by however much the viewport exceeds that width. It only touches
the screen edge while the visible width is still narrower than the design width, which is the first
15px of the smallest breakpoint. That makes it narrower than `.l-fluid-width` through most of that
breakpoint.

The six class names are `.l-static-width`, `.l-fluid-width`, `.l-full-width`, `.l-static-bleed`,
`.l-fluid-bleed` and `.l-full-bleed`. The `l-` prefix is a convention, not part of the contract, so
you can rename it to whatever your codebase uses.

The grid reads two more values from the mapping block, `--layout-columns` and `--layout-gutter`, so a
section's width and its columns cannot disagree.

## 2. When to use it

Most pages put content in a **container**: a centred column with a maximum width and a side margin.
The obvious way to build one is a single rule on the section that sets `max-inline-size`,
`margin-inline: auto` and `padding-inline` on every child. It breaks down. The parent ends up
deciding the width of elements it knows nothing about, including ones that should not be capped, and
any child that disagrees has to beat that rule on specificity.

These six classes take the opposite approach: **a width belongs to the element that has it.** There
is no rule on the ancestor at all. `.l-fluid-width` is the default container, written on the element
that owns the width, and applied once at setup. An element either has a width class or it does not.
One section can differ without a wrapper, an extra class or a specificity fight, and the class is
visible in the inspector, where an inherited cap is not.

Every so often a section has to be wider than the container: a full-width photograph, a background
that reaches the screen edge, a table that needs more room than the text column, an image that must
align with the page frame rather than the text.

The usual fixes are `width: 100vw`, negative margins or `calc(50% - 50vw)`. All three are fragile.
These classes replace them with two questions you answer once per section: **how wide should it be,
and does it extend past the side margin?** Apply them to a whole section or block: backgrounds,
media, tables and wide figures.

**A background that only has to reach the screen edge usually needs no width class.** In Edge
Delivery Services (EDS) a `<div class="section">` already spans the screen, so its background is
full-width for free. Use a width class when the content itself must be wider than the container: the
section's direct child gets `.l-full-bleed` and the article inside it gets the width. Reaching for a
bleed just to get a background is how you end up with full-width text.

Do not use a width class for:

- an element inside running text — that is a `figure` or `blockquote` style;
- the grid — one element should not carry both, because the grid divides whatever width it is given;
- overlays, modals or anything positioned — these classes assume normal flow.

Use the grid for content that must line up with the design's columns: a text-and-media split, a card
row whose outer edges align with the grid, a footer's link columns. A row of cards that only needs to
fill the space is simpler as `repeat(auto-fit, minmax(…, 1fr))` in the component's CSS, because it
does not claim to align with anything. A deck whose count is a design decision per breakpoint, and
whose short last row has to sit left, centre or right, is the third case: use the flex deck in
section 15. The grid, the flex deck and `auto-fit` share the same width class and differ only in how
they divide it.

## 3. Breakpoints

A **breakpoint** is a range of viewport widths that shares one layout. Each one needs four numbers:
content width `C`, side margin `M`, column count `N` and gutter `G`. The design width follows:
`F = C + 2M`.

`F` is a **viewport** width, not a visible width, because a breakpoint is a media query and a media
query counts the classic scrollbar. That one fact is why the measured values come out 15px narrower
than the design table suggests.

Your designer supplies `C` and `M`, or any two of `C`, `M` and `F` with the third derived by
arithmetic, plus `N` and `G` from the same row. List the breakpoints in **ascending** order of design
width and treat the first as the base: **N breakpoints produce N − 1 media queries.**

### 3.1 The design spec

The worked example uses this design spec:

| Breakpoint | Width viewport | Width content | Columns | Gutter | Margin (outer) | Column width |
|---|---|---|---|---|---|---|
| XL (large desktop) | 1440px | 1312px | 12 | 32px | 64px | 80px |
| LG (small desktop) | 1024px | 936px | 12 | 24px | 44px | stretch/auto |
| MD (tablet) | 768px | 704px | 6 | 16px | 32px | stretch/auto |
| SM (mobile) | 375px | 343px | 2 | 12px | 16px | stretch/auto |

Four of the seven columns supply the inputs: **Width content** is `C`, **Margin (outer)** is `M`,
**Columns** is `N` and **Gutter** is `G`. `Columns` is the design's own label for the column count.
**Width viewport** is the design width `F`. **Column width** is derived and never supplied: at XL it
closes exactly, `12 × 80 + 11 × 32 = 1312`, and the other breakpoints read `stretch/auto`, so an even
split is computed rather than stored.

Derived inputs:

| Breakpoint | `@media` | `C` | `M` | `N` | `G` | Design width `C + 2M` |
|---|---|---|---|---|---|---|
| SM | base — **no query** | 343 | 16 | 2 | 12 | **375** |
| MD | `min-width: 768px` | 704 | 32 | 6 | 16 | 768 |
| LG | `min-width: 1024px` | 936 | 44 | 12 | 24 | 1024 |
| XL | `min-width: 1440px` | 1312 | 64 | 12 | 32 | 1440 |

All four rows close: `343 + 32 = 375`, `704 + 64 = 768`, `936 + 88 = 1024` and
`1312 + 128 = 1440`.

> **Note:** an earlier version of this spec listed **360** as the SM viewport width, and that does not
> close: 343 of content with a 16px margin is a 375 design width. The content width and margin are the
> design's real numbers, so 375 wins and 360 is better read as the narrowest supported device than as a
> breakpoint. Nothing downstream changes, because the first breakpoint has no media query and neither
> number ever reaches the stylesheet. The one visible effect is that `fluid-width` reads 313 at a 360px
> viewport, while `static-width`'s 343 appears from a 358px viewport.

**One breakpoint, with no media queries, is valid.** `C`, `M`, `N` and `G` become constants, there are
no queries, and the contract, matrix and grid are unchanged. It makes a good first test of your
wiring.

### 3.2 Config and mapping

Two layers, one job each.

- **Config** is the design team's data: four numbers per breakpoint, plus an optional row gutter,
  written as literals. The
  breakpoint comes first in the name, so the block reads like the design table, one row of values
  per breakpoint. It is declared once in `:root`, and nothing else ever assigns it.
- **Layout** is the interface the stylesheet reads: one value per property for the current
  breakpoint, assigned from config. Every media query is a mapping, and the classes read
  `--layout-*` only.

The mapping always has the same shape, so it is easy to check:

```
--layout-<name>: var(--grid-<breakpoint>-config-<name>);
```

Because the layers are separate, every value the design team supplies stays traceable to the design
spec, and a breakpoint change never edits the contract or the matrix. The layer is visible in the
name: `--grid-*` is design data, `--layout-*` is what a rule gives an element. Two mistakes are worth
naming: a `--grid-*` declared outside `:root`, and a `--layout-*` given a literal number instead of a
`var()`.

The config block is the only place you edit design values. The only other numbers in the file are the
media query thresholds, and those are the design widths from the same spec.

```css
/* config — the design team's numbers, one set per breakpoint. Written once, never reassigned. */
:root {
  --grid-sm-config-content-width: <C of SM>;
  --grid-sm-config-side-margin: <M of SM>;
  --grid-sm-config-columns: <N of SM>;
  --grid-sm-config-gutter: <G of SM>;
  --grid-sm-config-row-gutter: <RG of SM, or G>;

  /* … one group per remaining breakpoint … */

  --grid-xl-config-content-width: <C of the largest breakpoint>;
  --grid-xl-config-side-margin: <M of the largest breakpoint>;
  --grid-xl-config-columns: <N of the largest breakpoint>;
  --grid-xl-config-gutter: <G of the largest breakpoint>;
  --grid-xl-config-row-gutter: <RG of the largest breakpoint, or G>;
}

/* layout — what the stylesheet reads, resolved for the current breakpoint. */
:root {
  --layout-content-width: var(--grid-sm-config-content-width);
  --layout-side-margin: var(--grid-sm-config-side-margin);
  --layout-columns: var(--grid-sm-config-columns);
  --layout-gutter: var(--grid-sm-config-gutter);
  --layout-row-gutter: var(--grid-sm-config-row-gutter);

  /* constants: the caps the fluid classes converge on */
  --layout-content-width-max: var(--grid-xl-config-content-width);
  --layout-side-margin-max: var(--grid-xl-config-side-margin);
}

@media (min-width: <design width of MD>) {
  :root {
    --layout-content-width: var(--grid-md-config-content-width);
    --layout-side-margin: var(--grid-md-config-side-margin);
    --layout-columns: var(--grid-md-config-columns);
    --layout-gutter: var(--grid-md-config-gutter);
    --layout-row-gutter: var(--grid-md-config-row-gutter);
  }
}

/* … one block per remaining breakpoint … */

@media (min-width: <design width of the largest breakpoint>) {
  :root {
    --layout-content-width: var(--grid-xl-config-content-width);
    --layout-side-margin: var(--grid-xl-config-side-margin);
    --layout-columns: var(--grid-xl-config-columns);
    --layout-gutter: var(--grid-xl-config-gutter);
    --layout-row-gutter: var(--grid-xl-config-row-gutter);
  }
}
```

Filled in with the four breakpoints above:

```css
:root {
  --grid-sm-config-content-width: 343px;
  --grid-sm-config-side-margin: 16px;
  --grid-sm-config-columns: 2;
  --grid-sm-config-gutter: 12px;
  --grid-sm-config-row-gutter: 12px;

  --grid-md-config-content-width: 704px;
  --grid-md-config-side-margin: 32px;
  --grid-md-config-columns: 6;
  --grid-md-config-gutter: 16px;
  --grid-md-config-row-gutter: 16px;

  --grid-lg-config-content-width: 936px;
  --grid-lg-config-side-margin: 44px;
  --grid-lg-config-columns: 12;
  --grid-lg-config-gutter: 24px;
  --grid-lg-config-row-gutter: 24px;

  --grid-xl-config-content-width: 1312px;
  --grid-xl-config-side-margin: 64px;
  --grid-xl-config-columns: 12;
  --grid-xl-config-gutter: 32px;
  --grid-xl-config-row-gutter: 32px;
}

:root {
  --layout-content-width: var(--grid-sm-config-content-width);
  --layout-side-margin: var(--grid-sm-config-side-margin);
  --layout-columns: var(--grid-sm-config-columns);
  --layout-gutter: var(--grid-sm-config-gutter);
  --layout-row-gutter: var(--grid-sm-config-row-gutter);

  --layout-content-width-max: var(--grid-xl-config-content-width);
  --layout-side-margin-max: var(--grid-xl-config-side-margin);
}

@media (min-width: 768px) {
  :root {
    --layout-content-width: var(--grid-md-config-content-width);
    --layout-side-margin: var(--grid-md-config-side-margin);
    --layout-columns: var(--grid-md-config-columns);
    --layout-gutter: var(--grid-md-config-gutter);
    --layout-row-gutter: var(--grid-md-config-row-gutter);
  }
}

@media (min-width: 1024px) {
  :root {
    --layout-content-width: var(--grid-lg-config-content-width);
    --layout-side-margin: var(--grid-lg-config-side-margin);
    --layout-columns: var(--grid-lg-config-columns);
    --layout-gutter: var(--grid-lg-config-gutter);
    --layout-row-gutter: var(--grid-lg-config-row-gutter);
  }
}

@media (min-width: 1440px) {
  :root {
    --layout-content-width: var(--grid-xl-config-content-width);
    --layout-side-margin: var(--grid-xl-config-side-margin);
    --layout-columns: var(--grid-xl-config-columns);
    --layout-gutter: var(--grid-xl-config-gutter);
    --layout-row-gutter: var(--grid-xl-config-row-gutter);
  }
}
```

Four rules keep this portable.

1. **Thresholds are design widths.** A breakpoint starts where its design width is reached, so use
   `C + 2M`, not the spec's viewport column, when the two disagree. In the example they disagree only
   at SM, which is the base and never becomes a query. Write the choice down wherever QA reads a
   design number.
2. **The cap pair is a constant.** `--layout-content-width-max` and `--layout-side-margin-max` point
   at the largest breakpoint's config and never change. Declared in the mapping block they exist at every
   width; declared inside the last query they would not, and `fluid-width` would stop capping until
   the last breakpoint, reading the full 1424 visible width at a 1439 viewport instead of 1312.
3. **The class layer reads `--layout-*` only.** The contract and matrix have no media query and never
   name a breakpoint, so adding or removing one touches the mapping block alone. Only the item rule
   repeats the thresholds, because it has to switch which span hook it reads.
4. **No viewport unit may enter config.** Every `--grid-*` value is a literal px from the
   design spec. Derive one from `dvh` or `100vw` and the breakpoint becomes a function of the toolbar
   or the scrollbar: it would change mid-scroll, and the "N breakpoints, N − 1 queries, one mapping"
   property breaks.

Both blocks use `:root`, and that is fine: they set different properties. `body` works identically,
because custom properties inherit, but pick one and stay with it. If your app already publishes
breakpoints in `rem`, convert once: `48rem` at a 16px root is `768px`.

### 3.3 Viewport width and visible width

A viewport width and a visible width are **not the same number when a classic scrollbar is on
screen**. A media query uses the first; every `%` in the contract uses the second. This is the single
most common reason a responsive layout ends up 15px off.

| Quantity | Classic scrollbar | Who reads it |
|---|---|---|
| `window.innerWidth` — the **viewport** | **counted** | `@media (width …)` and `100dvw` / `100vw` |
| `document.documentElement.clientWidth` — the **visible width** | excluded | every `%`, and therefore every width class |

So a media query and a percentage in the same stylesheet disagree by exactly one scrollbar:

| Viewport | `clientWidth` | Breakpoint selected | `fluid-width` (display) |
|---|---|---|---|
| 767 | 752 | SM | 720 |
| 768 | 753 | **MD** | 689 |
| 783 | 768 | MD | 704 |
| 1024 | 1009 | **LG** | 921 |
| 1039 | 1024 | LG | 936 |
| 1440 | 1425 | **XL** | 1297 |
| 1455 | 1440 | XL | 1312 |

What the table shows:

- **The breakpoint flips on the viewport.** `@media (min-width: 768px)` becomes true at a 768px
  viewport, where the visible width is 753. The content is therefore 689 there, not 704.
- **The `fluid` classes reach the design's `C` one scrollbar above the breakpoint.** MD's 704 arrives
  at a 783px viewport and XL's 1312 at 1455. A 1440px viewport is the XL breakpoint with 1297 of fluid
  content. `static-width` and `static-bleed` are the exceptions, because their cap is a fixed width:
  they take their breakpoint's numbers at the breakpoint itself.
- **A Figma frame is a viewport width, and its content is `F − s − 2M`.** With a 15px scrollbar that
  is 375 → 328, 768 → 689, 1024 → 921, 1440 → 1297. The three width classes only agree with each other
  when the visible width equals the design width, which happens at viewport `F + s`: 390, 783, 1039
  and 1455.
- **Every measured value here is a viewport width**, because that is the number a media query reads
  and the number tools ask for: a device-width field, a dragged window, a screenshot preset. A tool
  that hides classic scrollbars, as most mobile emulation does, has visible width equal to the
  viewport, so its numbers are 15px wider at every row. That is the overlay case, where the
  generator's `--scrollbar` argument is 0.
- **`scrollbar-gutter` does not remove the 15px.** It makes the gutter permanent, so the visible width
  stops depending on content height and a page that grows tall cannot move the layout mid-scroll.

  ```css
  html { scrollbar-gutter: stable; }
  ```

  Without it, a page shorter than the viewport has no scrollbar and `clientWidth` is the full viewport,
  so every measured width is 15px wider; add a paragraph, and the content shifts. With it, the number
  is fixed at `viewport − 15` from the first paint, one scrollbar below the viewport on purpose, and
  the layout never moves mid-scroll. A horizontal scrollbar consumes height, not width, so it cannot
  feed back into a breakpoint and there is no resize loop to guard against.
- **On platforms with overlay scrollbars** (macOS with "show scroll bars: when scrolling", iOS,
  Android) there is no classic scrollbar. `s = 0`, the two widths coincide, and every *uncapped* width
  reads 15px wider; capped widths do not move. Do not tune the design for it, because Windows and
  Linux use classic scrollbars and they are the majority.
- **`s` is measured, not assumed.** It is `window.innerWidth − document.documentElement.clientWidth`
  on the page you are testing. The reference tables use 15, the width of Chrome's Fluent scrollbar on
  Windows and Linux at 100% zoom (2025; earlier Chromium builds were about 17). Firefox and OS themes
  vary, page zoom moves it, and a page-wide `scrollbar-width: thin` moves it again. Read the number
  off the page and pass it to the generator rather than trusting a constant.

## 4. The six width classes

Paste both blocks verbatim. The contract holds the mechanics for all six classes; the matrix states
each class's bounds in one line.

```css
/* contract — the mechanics shared by all six classes */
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
```

The contract states the mechanics once: start at the parent's width, shrink or cap from there, centre
what is left, and carry no padding. The matrix sets only the bounds, and the contract's two `var()`
declarations apply them.

| Class | min-width | max-width |
|---|---|---|
| `.l-static-width` | `min(C, 100%)` | `C` |
| `.l-fluid-width` | `auto` | `min(100% − 2M, C_max)` |
| `.l-full-width` | `auto` | `100% − 2M` |
| `.l-static-bleed` | `auto` | `C + 2M` |
| `.l-fluid-bleed` | `auto` | `min(100%, C_max + 2M_max)` |
| `.l-full-bleed` | `auto` | `none` |

Four details matter.

- **`padding-inline: 0` is not cosmetic.** The cap applies to the border box, so padding comes out of
  the content width: a 64px inset on each side would remove 64px from each end of the text. A width
  class owns the whole element. If the inside needs an inset, put it on a child, where you can reason
  about it.
- **`margin-inline: auto` is the only centring mechanism.** No `calc()` margins, no negative margins,
  no `transform`. That is what makes the classes predictable at every width, including below the
  smallest design width.
- **The `--layout-width-min` and `--layout-width-max` declarations at the top are a reset, not a
  default.** Every class matches the contract, so every class receives both bounds, and the matrix
  overrides only the ones that class sets. This is what gives `fluid-width` its `auto` floor, so a
  nested class starts from a clean pair instead of inheriting an ancestor's bound.
- **`static-width`'s floor lives in a variable.** It is the one place a percentage sits inside a
  `min()`, and keeping it in `--layout-width-min` lets the matrix stay one row per class while the
  contract's single `min-inline-size` applies it. The `100%` still resolves against this element,
  because substitution happens at token level and resolution at used-value time.

The variables say **width**; the declarations say `min-inline-size` and `max-inline-size`. That is
deliberate: the name is the bound, and the property is the logical form, so in vertical writing mode
the bound rotates with the writing mode instead of staying physical. In ordinary horizontal text the
two are the same thing.

### 4.1 `.l-static-width` — a fixed text column

The width does not change inside a breakpoint.

At the smallest breakpoint it is 343 wide from a 358px viewport up, and all the movement is in the
whitespace around it: 8.5px per side at 375, 71 at 500, 204.5 at 767. Below a 358px viewport the
visible width is under 343, so it yields to its parent and a 320px viewport gets a 305px element with
no sideways scroll. At the largest breakpoint it is still 1312 — 56.5px per side at 1440, 616.5 at
2560 — so the text column stops growing and the space around it grows instead.

Use it when prose or an article should stay at a readable width on a 4K monitor.

```html
<section class="section">
  <div class="article l-static-width">…</div>
</section>
```

### 4.2 `.l-fluid-width` — the page's normal content column

The width runs from edge to edge with one side margin on each side, up to the design maximum. This is
the default container, expressed as a class.

At the smallest breakpoint it is the visible width minus 32: 313 at a 360px viewport, 328 at 375, 453
at 500, 720 at 767. It always sits exactly one side margin from each edge, so it tracks the screen.

At the largest breakpoint it reaches the 1312 cap at a 1415px viewport. At the 1440 breakpoint it
drops to 1297, because the margin steps from 44 to 64 while the visible width there is 1425:
`1425 − 2 × 64 = 1297`. It climbs back to 1312 by 1455 and stays there — 136.5px per side at 1600,
296.5 at 1920 — and from 1455 up it is indistinguishable from `static-width`.

> **Every breakpoint has a dip.** The margin steps up at each threshold while the breakpoint is
> selected 15px before the visible width catches up, so `fluid-width` shrinks at every threshold and
> then grows again: 720 at 767 → 689 at 768 (−31), 944 at 1023 → 921 at 1024 (−23), 1312 at 1439 →
> 1297 at 1440 (−15). Only the last dip is purely the scrollbar; the others are mostly the margin
> step. This follows from `100% − 2M` with scrollbar-aware thresholds, and is not a bug.

Use it when you want the default. Every section's direct child gets it at setup.

```html
<section class="section">
  <div class="default-content-wrapper l-fluid-width"><h2>Normal section</h2></div>
</section>
```

### 4.3 `.l-full-width` — fills the screen but keeps the margin

The width runs from edge to edge with one side margin on each side and has no maximum, so it keeps
growing.

At the smallest breakpoint it is identical to `fluid-width` — 273 / 313 / 328 / 453 / 720 — because
the cap it lacks never comes into play. At the largest breakpoint it is 1297 at 1440, 1457 at 1600,
1777 at 1920 and 2417 at 2560, always the current margin from each edge. Here it is the *margin* that
stays constant, not the width. It dips at every threshold like `fluid-width`, by 39px at the last:
1336 at 1439 becomes 1297 at 1440 as the margin steps from 44 to 64.

Use it when a section should use the full screen but still line up with the content edges on a wide
display: wide tables, large figures, media rows.

```html
<section class="section comparison">
  <div class="comparison-wrapper l-full-width">…</div>
</section>
```

### 4.4 `.l-static-bleed` — the design width itself

The content width plus both side margins, with no padding inside.

At the smallest breakpoint it is 375 once the viewport reaches 390; below that it clamps to the
visible width (360 at a 375px viewport) rather than overflowing, because a bleed can never exceed its
parent. Above 390 it is inset by half the leftover: 55 on a 500 viewport, 188.5 on a 767 viewport. It
is therefore *narrower than `.l-fluid-width`* through most of the smallest breakpoint.

At the largest breakpoint it is 1440 from a 1455 viewport up. At 1440 it clamps to the 1425 visible
width and sits flush; then 72.5 inset at 1600, 232.5 at 1920, 552.5 at 2560. This is the widest the
page is ever allowed to be.

Use it when a background must stop at the page frame rather than reach the screen edge.

```html
<section class="section">
  <div class="l-static-bleed page-canvas">…</div>
</section>
```

### 4.5 `.l-fluid-bleed` — the screen, up to the page's maximum canvas

The visible width, but never wider than the largest design width.

At the smallest breakpoint it is exactly the visible width — 345, 485, 752 — all flush at 0, because
the 1440 cap is far away. At the largest breakpoint it is 1440 from a 1455 viewport up, and there it
becomes indistinguishable from `static-bleed`: flush at 1440, 72.5 inset at 1600, 552.5 at 2560.
Above the final breakpoint it stops being "the screen".

The cap is `C_max + 2M_max` of the **largest** breakpoint, never the current one. A per-breakpoint
value would pin the bleed to the current design width — 1024 through almost all of LG, then a jump to
1425 at the XL breakpoint — so it would move exactly where it should stand still.

Use it when a background should reach the edge on a laptop but not stretch across a 4K display.

```html
<section class="section feature">
  <div class="feature-wrapper l-fluid-bleed">…</div>
</section>
```

### 4.6 `.l-full-bleed` — the screen, always

The visible width at every size.

At the smallest breakpoint it is the visible width — 345, 485, 752 — exactly one side margin wider on
each side than `full-width`, and identical to `fluid-bleed`, because the cap is nowhere near. At the
largest breakpoint it is the visible width unconditionally: 1585 at 1600 and 2545 at 2560. It is the
only class that still grows at the top of the scale.

Use it when a video or a background colour must reach the true edge and the content inside owns its
own padding.

```html
<section class="section hero">
  <div class="hero-wrapper l-full-bleed">
    <div class="hero-inner">…</div>
  </div>
</section>
```

### 4.7 The whole system at a glance

| | Smallest breakpoint (0 → 767) | Largest breakpoint (1440 → ∞) |
|---|---|---|
| widths | `fluid` = `full` | `static` = `fluid` (from 1455; `fluid` dips 15px at the breakpoint) |
| bleeds | `fluid` = `full` | `static` = `fluid` |
| the odd one out | `static` — fixed 343; below a 358px viewport it gives up the fixed width rather than overflowing | `full` — keeps growing |

Two endpoints explain the whole table. At the bottom, `fluid` and `full` look the same, because the
cap that separates them is far above the screen. At the top, `static` and `fluid` look the same once
`fluid` has reached its cap. `full` separates from the rest only at the top, and `static` only at the
bottom.

## 5. Applying a width class

Add one class to the element that should be that wide. One rule matters:

> **The class goes on an element whose parent is at least as wide as the widest width it can take.**

In EDS that is the section's direct child: the block wrapper or `.default-content-wrapper`, whose
parent (`.section`) already spans the screen.

`margin-inline: auto` centres by distributing the *leftover* space. An element wider than its parent
has no leftover space, so the autos collapse to zero and the overflow goes to the right. That is
geometry, not convention. Put the class one level too deep and every `100%` resolves against the
content width instead of the visible width, which silently turns `full-bleed` into "full width of the
content". One level lower than the wrapper is `div.section > div > div`, which EDS reads as a block
name, so never put a width class there.

**The default is a class, applied once.** After the sections and blocks are set up, one pass gives
every section's direct child `.l-fluid-width` unless it already carries one of the six. As a result:

- authored prose and every block sit in the container with no markup and no ancestor rule;
- a block that needs a different width claims its own wrapper in its block's `decorate` function, and
  the default is replaced rather than joined.

```js
// the six names, so "exactly one" can be enforced rather than assumed
const WIDTH_CLASSES = [
  'l-static-width', 'l-fluid-width', 'l-full-width',
  'l-static-bleed', 'l-fluid-bleed', 'l-full-bleed',
];

function setWidthClass(el, widthClass) {
  WIDTH_CLASSES.forEach((name) => el.classList.remove(name));
  el.classList.add(widthClass);
}

// a block that must reach both edges claims its wrapper
export default function decorate(block) {
  setWidthClass(block.parentElement, 'l-full-bleed');
}
```

```html
<!-- what the browser has after setup: one class on the element that owns the width -->
<div class="section banner-container">
  <div class="banner-wrapper l-full-bleed">
    <div class="banner block">…</div>
  </div>
</div>

<!-- default: the class is added for you, and the section's own background is still full-width -->
<div class="section">
  <div class="default-content-wrapper l-fluid-width"><h2>Normal section</h2></div>
</div>
```

Because the class is on the element, exactly one width applies and there is nothing to override. Two
consequences are worth knowing:

- **A block never writes `max-width: none` or resets a wrapper's padding.** There is no ancestor rule
  to undo, so a wrapper rule in block CSS that duplicates the container is a bug, not a safety net.
- **An unclassed wrapper is edge-to-edge.** That is the one failure mode of this model, and the reason
  the default pass exists.

If your page wraps everything in an outer, centred `max-width` container, the classes will cap at it
rather than at the visible width. Either remove that wrapper for those sections or move the class
above it.

A bleed carries **no padding**, by design. The block inside it must own whatever inset it needs, or
its text will touch the screen edge.

## 6. Reference values

These widths were measured against real section wrappers using this contract. The first column
is a **viewport** width: the number you set in DevTools, drag in a browser, or give to a screenshot
tool. Every cell is **rendered width @ left offset** in px, relative to the section. The visible width
is the viewport minus a 15px classic scrollbar, so a 375 viewport measures 360. No class carries
padding, so the visible width equals the content width: the number you read is both the element and
its content. Generate the table from the breakpoint rows; do not retype a cell.

| Viewport | static-width | fluid-width | full-width | static-bleed | fluid-bleed | full-bleed |
|---|---|---|---|---|---|---|
| 320 | 305@0 | 273@16 | 273@16 | 305@0 | 305@0 | 305@0 |
| 360 | 343@1 | 313@16 | 313@16 | 345@0 | 345@0 | 345@0 |
| **375** (SM) | 343@8.5 | 328@16 | 328@16 | 360@0 | 360@0 | 360@0 |
| 500 | 343@71 | 453@16 | 453@16 | 375@55 | 485@0 | 485@0 |
| 767 | 343@204.5 | 720@16 | 720@16 | 375@188.5 | 752@0 | 752@0 |
| **768** (MD) | 704@24.5 | 689@32 | 689@32 | 753@0 | 753@0 | 753@0 |
| 1023 | 704@152 | 944@32 | 944@32 | 768@120 | 1008@0 | 1008@0 |
| **1024** (LG) | 936@36.5 | 921@44 | 921@44 | 1009@0 | 1009@0 | 1009@0 |
| 1200 | 936@124.5 | 1097@44 | 1097@44 | 1024@80.5 | 1185@0 | 1185@0 |
| 1400 | 936@224.5 | 1297@44 | 1297@44 | 1024@180.5 | 1385@0 | 1385@0 |
| **1439** | 936@244 | 1312@56 | 1336@44 | 1024@200 | 1424@0 | 1424@0 |
| **1440** (XL) | 1312@56.5 | 1297@64 | 1297@64 | 1425@0 | 1425@0 | 1425@0 |
| 1600 | 1312@136.5 | 1312@136.5 | 1457@64 | 1440@72.5 | 1440@72.5 | 1585@0 |
| 1920 | 1312@296.5 | 1312@296.5 | 1777@64 | 1440@232.5 | 1440@232.5 | 1905@0 |
| 2560 | 1312@616.5 | 1312@616.5 | 2417@64 | 1440@552.5 | 1440@552.5 | 2545@0 |

Nothing overflows at any width. `static-width`'s floor is `min(C, 100%)`, so below a 358px viewport it
gives up the fixed width (305 at 320) instead of scrolling the document sideways. That is the WCAG
1.4.10 reflow requirement, and the only reason the floor is a `min()`.

Five things in the table are worth naming:

- **The three widths agree with each other, and the three bleeds agree with each other, only when the
  visible width equals the design width.** Those values are 375, 768, 1024 and 1440 *of visible width*,
  which is viewport 390, 783, 1039 and 1455. None of those viewports is 375/768/1024/1440. At a 768
  viewport the visible width is 753 and the widths disagree: `fluid-width` and `full-width` read 689
  while `static-width` reads 704, because the breakpoint flipped one scrollbar before the design's
  content ever fits. A test that samples the design widths by *viewport* proves nothing.
- **`fluid-width` reaches its cap at a 1415px viewport**, twenty-five pixels before the XL breakpoint,
  because the cap is `C_max (1312) + 2 × M_LG (44)`, so 1439 still reads 1312. It then loses 15px at
  the breakpoint and recovers at 1455.
- **`full-width` dips at every breakpoint**: 31px at 768 (720 → 689), 23px at 1024 (944 → 921) and
  39px at 1440 (1336@44 → 1297@64). The last row is the one most likely to be filed as a bug.
- **All three bleeds coincide at or below a 390px viewport**, because `static-bleed` clamps to the
  visible width there. From 390 to 767 it stays at 375 while the two fluid bleeds track the viewport;
  from 1440 up, `fluid-bleed` joins it at 1440 and only `full-bleed` keeps growing.
- **No cell depends on `vw`.** Run the whole matrix with `html { overflow-y: scroll }` and without:
  every number must be identical.

## 7. Changing breakpoints

Nothing in the contract or matrix changes. The config and mapping blocks change mechanically:

```
config        --grid-<breakpoint>-config-<name>, literal px, :root only
mapping       --layout-<name>: var(--grid-<breakpoint>-config-<name>), one per query
queries       N − 1
constants     --layout-content-width-max, --layout-side-margin-max = the last config row, at the base
from F, M     C = F − 2M          from F, C   M = (F − C) / 2
```

**The contract does not depend on the breakpoint count; the tables do.** Three, four, five and seven
breakpoints all work, and the six classes never learn how many there are, but every number is
*derived* from the same rows, so generate it rather than typing it. The generator is small enough to
write yourself. It takes the breakpoint table as an array of rows
(`{ name, designWidth, C, M, N, G }`) plus one option for the scrollbar width (`15` for a classic
scrollbar, `0` for an overlay platform), and prints the width matrix and the grid tracks. This is
the whole portability claim: the contract knows nothing about the count, and neither does the script.

If the generator also prints the grid table, as `track count × gap` from the smallest breakpoint to
the largest, a breakpoint edit cannot leave a stale cell behind. Build the same check into a page and
it catches the live version too: re-derive the expected numbers from the breakpoint table in the
page, then compare them with `getBoundingClientRect`. An unpublished probe page is enough.

The worked ramps below vary only `C` and `M`, because the width classes do not read the grid. A page
that also uses the grid supplies `columns` and `gutter` in the same config row, and both layers
follow.

**Three breakpoints.** Drop the MD row. That leaves two media queries, and `C_max` / `M_max` come from
the XL row:

| Breakpoint | `@media` | `C` | `M` | Design width |
|---|---|---|---|---|
| SM | base | 343 | 16 | 375 |
| LG | `min-width: 1024px` | 936 | 44 | 1024 |
| XL | `min-width: 1440px` | 1312 | 64 | 1440 |

| Viewport | static-width | fluid-width | full-width | static-bleed | fluid-bleed | full-bleed |
|---|---|---|---|---|---|---|
| **375** (SM) | 343@8.5 | 328@16 | 328@16 | 360@0 | 360@0 | 360@0 |
| 767 | 343@204.5 | 720@16 | 720@16 | 375@188.5 | 752@0 | 752@0 |
| **1024** (LG) | 936@36.5 | 921@44 | 921@44 | 1009@0 | 1009@0 | 1009@0 |
| 1439 | 936@244 | 1312@56 | 1336@44 | 1024@200 | 1424@0 | 1424@0 |
| **1440** (XL) | 1312@56.5 | 1297@64 | 1297@64 | 1425@0 | 1425@0 | 1425@0 |
| 2560 | 1312@616.5 | 1312@616.5 | 2417@64 | 1440@552.5 | 1440@552.5 | 2545@0 |

**Seven breakpoints.** That gives six queries and a linear ramp: `C` grows by 184 per breakpoint and
`M` by 8.

| Breakpoint | `@media` | `C` | `M` | Design width |
|---|---|---|---|---|
| 0 | base | 268 | 16 | 300 |
| 1 | 500 | 452 | 24 | 500 |
| 2 | 700 | 636 | 32 | 700 |
| 3 | 900 | 820 | 40 | 900 |
| 4 | 1100 | 1004 | 48 | 1100 |
| 5 | 1300 | 1188 | 56 | 1300 |
| 6 | 1500 | 1372 | 64 | 1500 |

| Viewport | static-width | fluid-width | full-width | static-bleed | fluid-bleed | full-bleed |
|---|---|---|---|---|---|---|
| **300** (b0) | 268@8.5 | 253@16 | 253@16 | 285@0 | 285@0 | 285@0 |
| 499 | 268@108 | 452@16 | 452@16 | 300@92 | 484@0 | 484@0 |
| **700** (b2) | 636@24.5 | 621@32 | 621@32 | 685@0 | 685@0 | 685@0 |
| 1439 | 1188@118 | 1312@56 | 1312@56 | 1300@62 | 1424@0 | 1424@0 |
| 1440 | 1188@118.5 | 1313@56 | 1313@56 | 1300@62.5 | 1425@0 | 1425@0 |
| **1500** (b6) | 1372@56.5 | 1357@64 | 1357@64 | 1485@0 | 1485@0 | 1485@0 |
| 2560 | 1372@586.5 | 1372@586.5 | 2417@64 | 1500@522.5 | 1500@522.5 | 2545@0 |

`C_max` is 1372 and `M_max` is 64, so `fluid-width` caps at 1372 and `fluid-bleed` at 1500. With seven
breakpoints, `fluid-width` and `full-width` are identical in six of the seven, because only the top
breakpoint separates them.

**What does not change:**

- the contract and matrix, byte for byte;
- the number of classes, their names, or which one to reach for;
- the collapse pattern: `fluid` equals `full` at the bottom, `static` equals `fluid` at the top.

What a breakpoint-count change does touch is the grid's item rule, which has one media block per
breakpoint and whose hook families are named after the breakpoints. Renaming those hooks is the only
edit that reaches content: a span set as `--layout-span-md` stops applying if MD is deleted. Choose the
names when you choose the breakpoints, because authors write them.

## 8. Verifying your setup

Sample fifteen **viewport** widths. The interesting ones sit just below a breakpoint threshold, where
one layout hands over to the next: on the threshold itself every class agrees, so it proves nothing.

```
320  360  375  500  767  768  1023  1024  1200  1400  1439  1440  1600  1920  2560
```

The bold rows in the reference table are the sampled edges: each breakpoint threshold and the width
immediately below it. Sample those, not the middle of a breakpoint. Set the **viewport** width; the
visible width is 15px narrower. Assert three things per cell:

1. **Rendered width** equals the generated value for that viewport — diff against the table you
   generated, rather than reading the reference table by eye.
2. **Left offset** equals the generated value. This is the proof that centring came from
   `margin-inline: auto` and nothing else.
3. **`document.documentElement.scrollWidth === document.documentElement.clientWidth`** — true for all
   six classes at every width now that `static-width`'s floor is clamped to the parent.

Then four structural checks:

- **Breakpoints agree with the viewport.** For each threshold, the media query's own answer must match
  the arithmetic: `matchMedia('(min-width: 768px)').matches === (innerWidth >= 768)`, and the same at
  1024 and 1440. The right-hand side is `innerWidth`, **not** `clientWidth`: at a 768 viewport the
  query is true and the visible width is 753. `innerWidth − clientWidth` should read the platform's
  `s` — 15 on Windows and Linux at 100% zoom, 0 where scrollbars overlay.
- **The gutter does not move the numbers.** Run the whole matrix twice, once with
  `document.documentElement.style.overflowY = 'scroll'` and once without. Every cell must be identical.
  If a number changes, either a viewport unit is in the path or `scrollbar-gutter: stable` is missing.
- **Nesting.** Put `fluid-width` inside `static-width` and confirm that it measures the *inner* width.
  If it measures the outer width, the reset is missing.
- **No media query in the class layer.** Grep your sheet for `@media` between the contract and the
  matrix. There should be none; if there is, a breakpoint has leaked into the classes.

A snippet that produces the report format used above:

```js
// the six classes, listed rather than matched by prefix: `.l-grid` is not a width class,
// so `[class*="l-"]` would also count every grid as a measured element.
const WIDTH_CLASSES = [
  'l-static-width', 'l-fluid-width', 'l-full-width',
  'l-static-bleed', 'l-fluid-bleed', 'l-full-bleed',
];
const client = document.documentElement.clientWidth;
// log the viewport too: the reference table is indexed by viewport width, and the two differ
// by one classic scrollbar.
const win = window.innerWidth;

const cell = (el) => {
  const r = el.getBoundingClientRect();
  const p = el.parentElement.getBoundingClientRect();
  return `${Math.round(r.width)}@${Math.round((r.left - p.left) * 10) / 10}`;
};

const boxes = [...document.querySelectorAll('.section > div')].filter(
  (el) => WIDTH_CLASSES.filter((name) => el.classList.contains(name)).length === 1,
);
console.log(`win ${win} client ${client}, ${boxes.length} wrappers, scrollWidth ${document.documentElement.scrollWidth}`);
boxes.forEach((el) => console.log(el.className, cell(el)));
```

Report each cell as `width@left`, with an integer width and one decimal of offset, for example
`1312@56`. Two details make the report trustworthy. First, `cell` reads the **parent's** rect for the
offset, so a nested element reports its inset inside its immediate parent rather than against the page.
Second, the filter asserts exactly one width class per wrapper: zero means an unclassed wrapper and two
means a `setWidthClass` bug.

If you also use the grid, verify it on the same page, and you should: a grid has more derived
numbers than a width class and drifts more quietly. Five checks per breakpoint catch everything:

1. computed `grid-template-columns` has exactly `N` tracks;
2. each track equals `(C − (N − 1) × G) / N`;
3. `column-gap` equals `G`;
4. a cell with no hooks is `C` wide (the unset span is a full row);
5. an item with `--layout-span-<breakpoint>: 2` is `2 × track + G` wide.

Add a nested `.l-grid` inside a spanned cell and assert that its cells are *not* the outer span. Then
override `--layout-columns` on one wrapper and assert that the count follows the override rather than
the base breakpoint. Both failures are invisible in a screenshot.

## 9. Things to know

Every item below was verified on a real page.

### 9.1 Nested width classes rely on the reset

Custom properties inherit, but `min-inline-size` and `max-inline-size` do not. The contract therefore
declares both variables on every class (`auto` / `none`), so each class starts from a clean pair and the
matrix overrides only the bounds that class constrains. The reset is required, not decorative:
`static-width` sets a floor, so a `fluid-width` nested inside it would inherit that floor and measure
the outer width with its side margin gone. The same is true of any class, override or component that
sets either variable on an ancestor: you get 343 instead of 311 at a 375 viewport, 936 instead of 848
at 1200, and 1312 instead of 1184 at 1600. With the reset in place, the inner element measures its own
parent.

Two combinations remain non-idempotent: `fluid` inside `fluid` applies the side margin twice, and
`static` inside anything narrower gives up its fixed width, because the floor is `min(C, 100%)`.

### 9.2 A bleed cannot overflow its parent

`inline-size: 100%` sets the width to the parent's width, and `max-inline-size` can only reduce it, so
no bleed can exceed its parent at any width. Because `static-width`'s floor is also clamped to the
parent, nothing in the set overflows: at a 320 viewport the four clamped elements read 305,
`static-width` included, while `fluid-width` and `full-width` read 273.

### 9.3 `.l-static-width` below the smallest design width

A fixed width cannot be held below `C`, so the floor is `min(C, 100%)`: at a 320 viewport the element
is 305, flush, and it loses the fixed width rather than the layout. This is the WCAG 1.4.10 reflow case
— no horizontal scrolling at 320 CSS px, the equivalent of 400% zoom — and it is why the floor is a
`min()` rather than `C`. If you genuinely need 343 on a 320 screen, change `C` for the first breakpoint;
that is a design decision, not a CSS one.

### 9.4 A `min()` in a custom property resolves where it is used

The floor can live in `--layout-width-min: min(var(--layout-content-width), 100%)`; it does not need
its own `min-inline-size` declaration. `var()` substitutes tokens at computed-value time, and the
percentage inside `min()` resolves at used-value time against the element's own containing block,
which is the same width the property would measure if the `min()` were written inline. Measured side
by side in a 305px and a 400px containing block, both forms read 305 and 343. The claim that a variable
resolves "too early" and drops the `100%` term is not true in current engines. If you meet something
like it, an ancestor is setting the variable, not the `min()`. Keeping the floor in the variable is what
lets the matrix stay declarative: one class, one row of bounds, no property overrides after the
contract.

### 9.5 Width uses `100%`; height uses `svh`

**Never a viewport unit for width, never `vh` for height.**

**Width.** The parent section already spans the visible width, so `100%` is exact: it resolves against
the width the classes already use. `100dvw`, and `100vw`, which is the same number on this axis,
resolves against the **viewport**, classic scrollbar included. At a 1440 viewport with a classic
scrollbar it is 1440 while the visible width is 1425, so the element renders 15px wider than its own
parent, the document becomes 1440 wide inside a 1425 visible width, and it scrolls sideways by exactly
one scrollbar. That is also why a viewport unit must never feed config: it is one
scrollbar away from the number the media query used, so it disagrees with itself as soon as the page
grows a scrollbar. The dynamic form buys nothing here, because `dvw` differs from `vw` only on the
height axis, which is what toolbars change.

**Height.** This is where the dynamic units matter:

| Need | Use | Why not the others |
|---|---|---|
| Content must not sit behind a mobile toolbar (panels, sheets, above-the-fold copy) | `100svh` | `vh` is the *large* viewport on iOS, so the bottom of the content hides behind the toolbar |
| A decorative bleed that may grow with the toolbar | `100lvh` | stable, but clips content |
| Exact visible height, reflow during scroll acceptable (video, canvas, map) | `100dvh` | for anything with text, `dvh` resizes while the user scrolls |
| The safe default | `min-height: 100svh` | — |

A viewport unit may size an element's height, never config. Every `--grid-*` value is a literal
px from the design spec, and the mapping only copies it; derive one from `dvh` and the breakpoint
becomes a function of the toolbar, changing mid-scroll.

### 9.6 A bleed has no padding

`padding-inline` is reset to 0, so anything inside must own its own inset, or text touches the edge at
mobile widths. A width class does not have this problem, because its element already stops at the
content width.

### 9.7 A component rule on its own wrapper outranks a width class

A rule such as `.banner .banner-inner { padding: 0; max-width: none }` is (0,2,0) and beats `.l-*`
(0,1,0). With no ancestor container there is nothing to override, so such a rule is dead weight: delete
it rather than adding `!important`.

### 9.8 Only an equal-or-higher specificity rule beats a width class

A universal reset is **not** a threat: `* { margin: 0 }` is (0,0,0) and loses to `.l-*` (0,1,0)
however late it loads. What does win is a rule that targets the same element at one specificity step
or more: `.section > div { margin: 0 }` is (0,1,1), and a component's wrapper rule is (0,2,0). If you
must reset margins, keep it tag-only inside `:where()`, and check the element rather than the
stylesheet order.

### 9.9 Do not read the layout variables inside a component

`--layout-width-min` and `--layout-width-max` belong to the contract. Reading them picks up the
enclosing width class's cap and sends you debugging the wrong layer.

### 9.10 The contract must come before the matrix

Both selectors are (0,1,0), so source order decides, not specificity. If the contract lands *after*
the matrix, its `--layout-width-max: none` wins for all six classes and every width becomes full-bleed.
Nothing reports an error, nothing overflows, and the only visible sign is that the cap has vanished.
Keep the two blocks in the order shown.

### 9.11 An unclassed wrapper is edge-to-edge

With no ancestor container, an element that carries none of the six classes keeps `inline-size: auto`
and fills its parent, so text runs to the screen edge with no margin. That is the failure mode this
model accepts in exchange for dropping the ancestor rule, and it is why the default pass exists: every
section's direct child is given `.l-fluid-width` at setup unless it already carries a width class. Two
checks catch it:

- every direct child of `.section` exposes exactly one `l-` width class (six class names, not a prefix
  match);
- content added *after* the setup pass — a fragment, a widget — is re-checked, because it is the one
  case the default pass does not see.

### 9.12 Why not the obvious alternatives

| Approach | Why not |
|---|---|
| `width: 100dvw` | Resolves against the **viewport**, scrollbar included: at a 1440 viewport with a classic scrollbar it is 1440 while the visible width is 1425, so the element renders 15px wider than its parent and the document scrolls sideways by exactly one scrollbar. `100%` of a parent that already spans the visible width is exact. `100vw` is the same number on this axis, so the dynamic prefix buys nothing. |
| Negative margins (`margin-inline: calc(50% - 50vw)`) | Two `calc()`s that must stay in sync with the container's padding, break when the parent is narrower than the visible width, and add horizontal scroll for the same scrollbar reason. |
| `position: relative; left: 50%; transform: translateX(-50%)` | Takes the element out of the centring model, breaks with `overflow`, and cannot express "capped at the design width". |
| Grid column spans (`grid-column: 1 / -1`) *instead of* a width class | The grid divides the element; it cannot change the element's width. A grid still needs a parent that is already the width you want, so it is not an alternative to a width class; it is the layer under it. |
| A cap plus padding applied to every child of a section | The container again, one rule up: it cannot bleed, it caps elements that should not be capped, and every child that disagrees has to out-specify it. |
| JavaScript measuring the viewport | Unnecessary: this is pure CSS, works without JS, during SSR, and with JS disabled. The one JS step is applying the default class, which is not measurement. |

---

## 10. The grid

The width classes decide **how wide** a section is. The grid decides **how that width is divided**.

Both read the same mapping block, so there is no second set of breakpoints. `--layout-columns` and
`--layout-gutter` are already resolved by the block you filled in, so the grid follows every width
class at every width, from a single source of truth for both the outer width and the inner division.

```
width class   how wide: C, or wider, or edge to edge
grid          that width's tracks: N tracks, G apart
```

There are three class names: one grid and two kinds of item.

| Class | Role |
|---|---|
| `.l-grid` | the grid — one per divided block |
| `.l-grid__cell` | an item, an ordinary element that fills the tracks it spans |
| `.l-grid__subgrid` | an item that is *also* a grid, exposing its parent's tracks to its children |

The `__` is deliberate. A cell means nothing outside a grid, so it is a BEM **element** rather than a
standalone class. The width classes are standalone, because each one is a complete width.

```css
/* the grid — no media query: it reads the mapping block */
.l-grid {
  /* reset, not default — custom properties inherit, so without this a nested grid would
     take its ancestor cell's span */
  --layout-start-sm: initial;
  --layout-start-md: initial;
  --layout-start-lg: initial;
  --layout-start-xl: initial;
  --layout-span-sm: initial;
  --layout-span-md: initial;
  --layout-span-lg: initial;
  --layout-span-xl: initial;

  /* what an unset span means: the breakpoint's whole count, so a bare cell takes the row.
     A subgrid re-points this for its children. */
  --layout-span-fallback: var(--layout-columns);

  display: grid;
  grid-template-columns: repeat(var(--layout-columns), minmax(0, 1fr));
  column-gap: var(--layout-gutter);
}
```

The `--layout-span-fallback` line is what makes the item rule read `var(--layout-span-fallback)`
instead of `var(--layout-columns)` directly. That looks like extra indirection for one value, and
it is the only reason a subgrid can mean "one track" to its children while still meaning "full row" to
itself.

Two choices in that block matter.

- **`minmax(0, 1fr)`, not `1fr`.** A bare `1fr` track has an automatic minimum of `min-content`, so one
  long unbreakable string — a URL, a part number, a wide `<code>` — sets the minimum size for that
  track and pushes the whole grid past the container. `minmax(0, 1fr)` lets the track shrink and lets
  the content wrap or scroll where you decide rather than where it decides.
- **`column-gap`, not padding on the cells.** The gap sits *between* tracks, so the row closes on the
  content width exactly: at XL, `12 × 80 + 11 × 32 = 1312`, the whole content width with nothing left
  over. Padding on cells would put the outer margins inside `C`, and every derived number would come out
  short by one margin on each side.

The grid carries **no media query**. It reads `--layout-columns` and `--layout-gutter` as they
are, and the mapping block swaps them at each threshold.

It also ships **`column-gap` only**, with no `row-gap`. The horizontal gap is a grid value: it comes from
the breakpoint table, so the grid is right at every width without knowing anything about breakpoints.
The space *between* rows is vertical rhythm instead, which the block around the grid already owns — a
stack, a card deck, a footer's two rows. Keeping it out of the shared sheet means a grid that never
wraps does not inherit a gap it does not need, and a grid that does wrap answers the question locally:

```css
/* the block's own class, on the same element as .l-grid */
.card-deck { row-gap: var(--layout-gutter); }
```

Never use `padding` on the cells instead. Padding insets content from the track line and breaks the
alignment the grid exists to create.

`.l-grid__subgrid` is the one exception. Its rows are internal to the composition inside the cell,
which the surrounding block cannot see, so it gets a `row-gap` of its own.

The reset lists one pair per breakpoint, so add or remove them together with the breakpoints. A mismatch
costs nothing but two dead declarations, because the hooks are inert unless an item sets one.

## 11. Spans and starts

Items are placed by two hook families. Both are **breakpoint-keyed custom properties**, set inline or
from the component that owns the item, never as modifier classes.

| Hook | Meaning | Unset |
|---|---|---|
| `--layout-span-<breakpoint>` | how many tracks the item covers | `--layout-span-fallback`: the breakpoint's count in a grid (full row), `1` in a subgrid |
| `--layout-start-<breakpoint>` | the track line it starts on, 1-based | `auto` — normal sequential placement |

```css
/* item — one block per breakpoint after the base */
.l-grid__cell,
.l-grid__subgrid {
  min-inline-size: 0;
  grid-column: var(--layout-start-sm, auto) / span var(--layout-span-sm, var(--layout-span-fallback));
}

@media (min-width: 768px) {
  .l-grid__cell,
  .l-grid__subgrid {
    grid-column: var(--layout-start-md, auto) / span var(--layout-span-md, var(--layout-span-fallback));
  }
}

/* … one block per remaining breakpoint … */
```

The span fallback is **`--layout-span-fallback`**, which the grid sets to the current count
(`--layout-columns`) and a subgrid sets to `1` on its children. It is not a stored count. It prevents
two failures:

- **An overridden count.** If the fallback were a literal, or a config value pinned to one breakpoint
  such as `var(--grid-sm-config-columns)`, an overridden grid — a seven-track area, a nested deck —
  would span the *base* count, overflow the seven tracks and create implicit ones.
  `var(--layout-columns)` follows the current mapping and any override, so it always matches the grid
  it sits in.
- **A subgrid's children.** Inside a 6-track half, "full row" must mean six, not twelve. Reading the
  page count there would ask for twice the tracks the subgrid spans, so the same custom property is
  re-pointed to `1` on `.l-grid__subgrid > *`.

Read the three rules together.

- **An unset span means a full row.** Two `.l-grid__cell` elements with no hooks make two stacked
  full-width cells, not two tracks. That is the right default, because a row is a deliberate act.
- **A span counts tracks, not fractions.** `6` is a full row at MD (6 tracks) and half at LG (12), so
  the same number means different things in different breakpoints. Set the hook per breakpoint wherever
  the meaning must hold.
- **Nothing carries across a breakpoint.** Each breakpoint reads its own property, so a
  `--layout-span-sm: 2` says nothing about MD. That is the reason for the breakpoint-keyed form: a span
  is not a ratio.

The width of a spanning item, for checking by hand:

```
span n  →  n × track + (n − 1) × G        track = (C − (N − 1) × G) / N
```

`--layout-start-<breakpoint>` exists for the rare item that must not auto-place: a logo pinned to the
last tracks, a caption on the right half. Leave it unset for everything else.

## 12. Subgrid

A `.l-grid__subgrid` is an item *and* a grid. It joins its parent's track list instead of starting a new
grid at its own width, so its own children land on the parent's track lines:

```css
.l-grid__subgrid {
  display: grid;
  grid-template-columns: subgrid;
  row-gap: var(--layout-gutter);
}

/* its children divide the tracks it spans, so an unset span there is one track */
.l-grid__subgrid > * {
  --layout-span-fallback: 1;
}
```

That is the whole rule. It needs no second class and no media query, because the item rule already
places it. Without that placement, an element with `display: grid` inside a grid auto-places into one
track and `subgrid` spans one track, which looks as if subgrid is broken.

The second rule is written on the **children**, not on the subgrid, and that is not a style choice. A
custom property is inherited by the descendants of the element that declares it, so putting it on the
subgrid itself would also change the subgrid's *own* span fallback, the one that places it in the
parent. Declared on `> *`, it reaches exactly the children that need it: an unset child spans one track,
while the subgrid keeps its full-row default.

Use it when alignment has to survive nesting: a card's inner rows against the page's tracks, a footer's
columns, a media object whose text must start on the same line as the section above it. A plain nested
`.l-grid` is the right choice when the inner block only needs an even split, because it divides the
*cell*, which is usually what you want.

### A worked example — a half-row with three columns in it

This rule was written for one composition: a footer whose row splits 6 / 6, and whose right half is
itself three columns. The newsletter is a plain cell; the link columns live in a subgrid.

```html
<!-- 12 tracks at LG. The newsletter is a cell; the subgrid is an item that is also a grid. -->
<div class="l-grid">

  <!-- tracks 1–6: full row at SM and MD, the left half from LG -->
  <div class="l-grid__cell"
       style="--layout-span-sm: 2; --layout-span-md: 6; --layout-span-lg: 6; --layout-span-xl: 6">…</div>

  <!-- tracks 7–12: the same hooks, but it opens its parent's track list to its children -->
  <div class="l-grid__subgrid"
       style="--layout-span-sm: 2; --layout-span-md: 6; --layout-span-lg: 6; --layout-span-xl: 6">
    <div class="l-grid__cell"
         style="--layout-span-sm: 1; --layout-span-md: 2; --layout-span-lg: 2; --layout-span-xl: 2">…</div>
    <div class="l-grid__cell"
         style="--layout-span-sm: 1; --layout-span-md: 2; --layout-span-lg: 2; --layout-span-xl: 2">…</div>
    <div class="l-grid__cell"
         style="--layout-span-sm: 1; --layout-span-md: 2; --layout-span-lg: 2; --layout-span-xl: 2">…</div>
  </div>
</div>
```

At the design's XL (`C` 1312, `track` 80, `G` 32, reached at a 1455 viewport), measured from the
container's left edge: the subgrid begins on track line 7, at 672; each link column is `2 × 80 + 32 =
192` wide, at 672 / 896 / 1120; and the row ends at `1120 + 192 = 1312`, the full content width,
because `3 × 192 + 2 × 32 = 640`, exactly the six tracks the subgrid spans. Nothing was computed from
the subgrid's own width; every child was placed on the parent's line.

> **A subgrid divides the tracks it spans. It cannot expose more of them.**

So three equal items inside a half that spans 6 tracks are `span 2`, not `span 4`. Three `span 4` items
ask for twelve tracks in a space six tracks wide, and the browser does not refuse: it appends implicit
tracks to honour the request, so the outer layout looks correctly placed while the inside of it
overflows. In order of preference, when the items feel too narrow:

1. **give each item what the half can hold** — 2 tracks each, as above;
2. **widen the subgrid to all 12 tracks** and move the other cell onto its own row above;
3. **re-cut the page grid to 24 tracks** so that "half" is 12. This changes every measured number and is
   almost never the answer.

The breakpoint hooks are worth reading as a pair, because they are not the same number. The two top
cells are `2 / 6 / 6 / 6`: a full row at SM and MD, and half from LG. The link cells are `1 / 2 / 2 / 2`:
at SM one track each, so two per row and the third wraps onto a second row, which is what the subgrid's
`row-gap` is for; from MD two tracks each, three per row. At MD the halves stay stacked rather than
splitting 3 / 3, because a 3-track side leaves each link column a single 104px track and "Cancellation
and refund policy" breaks across three lines. Stacking gives them 224px.

A `subgrid` cannot change the count, which is the reason for it, and that is why every escape route above
moves something *else*: the columns' spans, the cells' rows, or the page grid itself. It also has the
narrowest support in this document. If your baseline is older than Chrome 117 / Safari 16 / Firefox 71,
give the subgrid a fallback: `grid-column` placement on its children, or drop the `display: grid` and let
the children flow.

## 13. Placement

Two one-line rules make the whole system behave.

> **1. The grid's parent must be at least as wide as the width it should fill.**

A grid fills its parent. Put it in the section, or in a width-class element, and it divides that width.
Put it inside something narrower — a padded card, a two-thirds column — and it divides *that*,
correctly and probably not what you meant.

> **2. Every direct child you care about carries `.l-grid__cell` or `.l-grid__subgrid`.**

An unclassed child is still a grid item, so it gets exactly one track and is placed normally. That is
legal and occasionally useful, but it is also how a missing class hides: the layout looks "nearly
right", with one item mysteriously narrow.

Nesting works because of the reset in the grid block. Custom properties inherit, so without it an inner
grid's cells would inherit the outer cell's span and the inner row would be sized for the wrong track
count. Each `.l-grid` re-declares the eight hooks as `initial`, which stops the inheritance at its own
subtree. Write a span on the item that should have it, never on an ancestor and never on a grid.

Finally, **one element should not be both a width class and a grid.** A width class answers "how wide is
this element"; the grid divides whatever width it is given. A grid inside a `bleed` divides a width
wider than `C` into `N` tracks, so the tracks are no longer the design's tracks. Keep grid content on a
`width` class, or on no class at all, unless the wider tracks are the intent. A default pass that classes
every section child will also class a grid placed there, so either place the grid inside a width-class
element or exclude grids from that pass.

## 14. Grid gotchas

### 14.1 A span larger than the breakpoint's count creates implicit tracks

Ask for `span 6` on a grid whose breakpoint has 2 tracks, and the browser does not clamp. It appends
tracks until six fit, then overflows the container and scrolls the page sideways. This is not an
error state you can style away. It is why spans are breakpoint-keyed and why a value must be checked
against each breakpoint's `N`. Set a large span only on the breakpoints whose count can hold it, and
leave the narrow ones unset so they fall back to a full row.

### 14.2 An explicit start is unsafe in a narrow breakpoint

`--layout-start-<breakpoint>: 7` on a grid with 12 tracks is the seventh line, which is fine. The same
item on a grid with 2 tracks is out of bounds, and the grid creates implicit tracks to honour it,
exactly as above. Auto-placement has no such edge, which is why starts should be the exception and
should be set only on the breakpoints that can hold them.

### 14.3 The column count and gutter must be per breakpoint

Setting them once at the base is the commonest mistake: the grid then keeps the base count at every
width while the surrounding layout reflows. They belong in the config block, on the same row as `C` and
`M`.

### 14.4 The grid divides whatever width it is given

A grid inside a padded wrapper divides the content width, not the container, so the outer tracks are
inset by the padding and do not align with the section above. Check the grid's own inline padding before
blaming the tracks.

### 14.5 A deck that only needs to fill does not need this grid

`repeat(auto-fit, minmax(…, 1fr))` inside the component is simpler, adapts without a breakpoint table,
and is right for a row of cards that may wrap. Use `.l-grid` when the items must land on *these* tracks
and align with the content around them; the lane count then becomes a design decision rather than a
function of width. When the count *is* a design decision but the cards do not need to land on the
page's tracks, section 15's flex deck is the smaller tool: one count hook on the deck instead of one
span hook per card.

### 14.6 `1fr` floors at `min-content`

The failure is intermittent: it appears only when one item contains something that cannot wrap.
`minmax(0, 1fr)` plus `min-inline-size: 0` on the items is the pair that makes overflow impossible.

### 14.7 A nested grid's cells inherit the outer span without the reset

The eight `initial` declarations in the grid block cost nothing and cannot be added later from a
component, because by then the inheritance has already happened. Paste them with the grid.

### 14.8 Inside a subgrid, an unset span is one track only if you copied the child rule

The item rule falls back to `--layout-span-fallback`, which the grid sets to the page count (`12` at LG)
and the subgrid re-points to `1` on its children. Copy the subgrid without that second rule and every
unclassed child reads the page count inside a 6-track span, so the grid appends implicit tracks and the
inside of the half overflows while the outside looks correctly placed. The fallback is right in both
places *only* because it is a variable with two values; a hard-coded `var(--layout-columns)` is
right in a grid and wrong in a subgrid, and the mistake never announces itself.

### 14.9 A wrapping grid has no row gap unless you add one

The grid ships `column-gap` only, so when items wrap — six cards at four per row, five link columns at
three per row — the rows sit flush against each other while the cells in a row are 16 or 32 apart. Add
`row-gap: var(--layout-gutter)` to the grid element from the block's own class. Do not imitate it
with `padding-block` on the cells: padding is inside the track, so the cells stop lining up with
everything stacked above and below them, and that alignment is why the grid was chosen.

## 15. Flex decks

A flex deck divides a width into **equal cards** and lets the count be a design decision per
breakpoint. It is the third way to divide a width, next to the grid and a component-local `auto-fit`:

```
width class   how wide: C, or wider, or edge to edge
flex deck     that width cut into n equal cards, n chosen per breakpoint
```

Three names, with the same BEM logic as the grid:

| Class | Role |
|---|---|
| `.l-flex` | the deck — one per card row |
| `.l-flex__item` | a card; required, because a deck may hold non-card children |
| `.l-flex--start`, `.l-flex--center`, `.l-flex--end` | the base alignment; optional |

The deck exists because `repeat(auto-fit, minmax(…, 1fr))` chooses the count from the width, while
here the count is designed: **2 at SM, 3 at MD and LG, 4 at XL**. A grid can express that too, but
then every card needs a span hook. The flex deck puts one count hook on the deck and leaves the cards
plain.

### 15.1 Counts

The count is a breakpoint-keyed custom property on the deck:

| Hook | Meaning | Unset |
|---|---|---|
| `--layout-flex-count-<breakpoint>` | cards per line in that breakpoint | the nearest smaller breakpoint; `1` at the base |

```css
/* flex — equal-width items, a per-breakpoint count, and a trailing-row alignment */
.l-flex {
  /* reset, not default — a nested deck does not inherit its parent's hooks */
  --layout-flex-count-sm: initial;
  --layout-flex-count-md: initial;
  --layout-flex-count-lg: initial;
  --layout-flex-count-xl: initial;
  --layout-flex-align-sm: initial;
  --layout-flex-align-md: initial;
  --layout-flex-align-lg: initial;
  --layout-flex-align-xl: initial;

  --layout-flex-count: var(--layout-flex-count-sm, 1);
  --layout-flex-justify: var(--layout-flex-align-sm, start);

  display: flex;
  flex-wrap: wrap;
  row-gap: var(--layout-row-gutter);
  column-gap: var(--layout-gutter);
  justify-content: var(--layout-flex-justify);
}
```

One media query per breakpoint after the base re-points the two resolved values. The chain is
cumulative, like the grid's span fallback:

```css
@media (min-width: 768px) {
  .l-flex {
    --layout-flex-count: var(--layout-flex-count-md, var(--layout-flex-count-sm, 1));
    --layout-flex-justify: var(--layout-flex-align-md, var(--layout-flex-align-sm, start));
  }
}
```

An unset breakpoint inherits the nearest smaller one. Set only the breakpoints where the count
changes:

```html
<div class="l-flex"
     style="--layout-flex-count-sm:2;--layout-flex-count-md:3;--layout-flex-count-lg:3;--layout-flex-count-xl:4">
```

Counts are capped by common sense, not CSS. More cards per line than the breakpoint has tracks is
legal — nothing overflows — but the cards stop lining up with the grid around them. Keep `n ≤ N`
where the deck sits beside grid content.

### 15.2 Items

Every card carries `.l-flex__item`. The item rule is what knows the count:

```css
.l-flex > .l-flex__item {
  box-sizing: border-box;
  min-inline-size: 0;
  flex: 0 1 calc((100% - (var(--layout-flex-count) - 1) * var(--layout-gutter)) / var(--layout-flex-count) - 0.02px);
}
```

- **`flex: 0 1 <basis>`** — do not grow, may shrink, start from one equal share. An item that grows
  would fill the trailing free space and erase the alignment.
- **`min-inline-size: 0`** — long content shrinks instead of overflowing, the same reason the grid
  uses `minmax(0, 1fr)`.
- **The basis** is `(C − (n − 1) × G) / n`: `n` cards plus the `n − 1` gutters between them.
- **The `0.02px` reserve** absorbs subpixel rounding. Browsers lay items out at fractional widths, so
  `3 × 296.0000001` can exceed the line and wrap the third card to a row of its own. The reserve is
  500× below the 0.5px tolerance the probe uses.

The item class is explicit, unlike the grid's cells, because a deck is also a flex container for
ordinary content: a caption, a spacer, a "load more" button. Opting in keeps the rule from turning
those into cards.

### 15.3 Alignment

`justify-content` aligns every flex line inside the deck. A full line has no free space, so only the
short trailing line visibly moves — which is the effect the design asks for.

Alignment is a hook as well, so it can change per breakpoint:

| Hook | Value | Unset |
|---|---|---|
| `--layout-flex-align-<breakpoint>` | `start`, `center`, or `end` | the nearest smaller breakpoint; `start` at the base |

The three classes are shorthand for the **base** breakpoint only:

```css
.l-flex--start  { --layout-flex-align-sm: start; }
.l-flex--center { --layout-flex-align-sm: center; }
.l-flex--end    { --layout-flex-align-sm: end; }
```

An inline hook beats the class, and every later breakpoint inherits it until another hook overrides
it. This deck is left at SM, centred from MD through LG, and right at XL:

```html
<div class="l-flex l-flex--start"
     style="--layout-flex-count-sm:2;--layout-flex-count-md:3;--layout-flex-count-lg:3;--layout-flex-count-xl:4;
            --layout-flex-align-md:center;--layout-flex-align-xl:end">
```

`start` and `end` are logical keywords, so the deck mirrors under `dir="rtl"` with no second
declaration. Never set `left` or `right`: those do not mirror.

### 15.4 Row gutter

The horizontal gap is the breakpoint's column gutter `G`, the same value the grid uses. The vertical
gap is a separate value, `rowGutter`, because a card deck usually wants more air between rows than
between cards, and often a different amount per breakpoint. It defaults to `G`:

```css
--layout-row-gutter: var(--grid-<bp>-config-row-gutter);
```

The generated sheet maps it beside `--layout-gutter` and reads it only in the deck:

```css
row-gap: var(--layout-row-gutter);
column-gap: var(--layout-gutter);
```

The grid and the subgrid never read `--layout-row-gutter`, so adding `rowGutter` to a config changes
flex decks and nothing else. Supply it on the row when the design has one:

```json
{ "name": "md", "label": "MD", "contentWidth": 704, "sideMargin": 32,
  "columns": 6, "gutter": 16, "rowGutter": 40 }
```

Because the deck reads the property on itself, one deck can override the resolved value without
touching the config — inline for a single gap, or in your own media queries for a per-breakpoint
exception. The studio's flex section does exactly that on two decks, running **8 / 16 / 24 / 32**
against the config's 12 / 16 / 24 / 32:

```css
.deck--tight { --layout-row-gutter: 8px; }
@media (min-width: 768px)  { .deck--tight { --layout-row-gutter: 16px; } }
@media (min-width: 1024px) { .deck--tight { --layout-row-gutter: 24px; } }
@media (min-width: 1440px) { .deck--tight { --layout-row-gutter: 32px; } }
```

### 15.5 Worked example — seven cards

The example config on a **2 · 3 · 3 · 4** ramp: 2 cards at SM, then 3 at MD and LG, 4 at XL. Seven
cards never fill the last line, so the trailing row aligns at every breakpoint.

| Breakpoint | n | RG | Card | Seven cards | Last row | Free |
|---|---|---|---|---|---|---|
| SM | 2 | 12 | 165.5 | 2 + 2 + 2 + 1 | 1 of 2 | 177.5 |
| MD | 3 | 16 | 224 | 3 + 3 + 1 | 1 of 3 | 480 |
| LG | 3 | 24 | 296 | 3 + 3 + 1 | 1 of 3 | 640 |
| XL | 4 | 32 | 304 | 4 + 3 | 3 of 4 | 336 |

"Free" is the unused width on the last line: `C − (last × card + (last − 1) × G)`. A centred last
line splits it evenly, so at MD the single card sits 240px from each edge; at SM the seventh card
sits 88.8px from each edge. `end` puts it flush right and `start` flush left. When the last line is
full there is no free space, and the alignment has nothing to move — which is why a ramp that leaves
a short row at every breakpoint shows the effect everywhere.

### 15.6 Flex, grid, or auto-fit

| The deck… | Use |
|---|---|
| has a designed count per breakpoint, and the trailing row must align | `.l-flex` with count hooks |
| must land on the page's tracks and align with grid content across rows | `.l-grid` with span hooks |
| only has to fill the space and wrap when it runs out | `repeat(auto-fit, minmax(…, 1fr))` in the component |
| needs cards of different widths | the grid, with spans |

A flex deck and a grid look identical while every row is full. They differ at the edges: the grid
shares the page's tracks exactly, while the deck divides its own width into equal cards. Choose by
what the neighbouring sections must line up with.

### 15.7 Flex gotchas

**A count larger than the breakpoint's columns is legal but misaligned.** Five cards on a two-track
breakpoint wrap across the content width; nothing overflows, but the cards no longer match the grid
above. Clamp the count in the component or add a narrower breakpoint.

**A nested deck needs its own count.** The deck resets both hook families, so a deck inside an
`l-flex__item` does not inherit the outer count. That is correct — the inner deck divides the card,
not the page — but the nested deck must sit inside its own item if it should share a line with other
cards:

```html
<div class="l-flex" style="--layout-flex-count-lg:3">
  <div class="l-flex__item">card</div>
  <div class="l-flex__item">
    <div class="l-flex" style="--layout-flex-count-lg:2">…</div>
  </div>
</div>
```

Putting `.l-flex` directly on an `.l-flex__item` makes that card a deck; its children start a new
line inside the card.

**Subpixel rounding.** A card may measure `295.9999` or `296.0001`. Compare with a tolerance (0.5px),
not equality, and leave the `0.02px` reserve in the formula. Removing it to "fix" a 0.02px difference
trades a harmless measurement for a card wrapping to its own row.

**RTL.** `row-gap`, `column-gap`, and the logical `start`/`end` values follow the writing mode. If a
deck reads wrong under `rtl`, look for a physical `margin-left` inside a card, not in the deck.

**Card padding is inside the card.** The basis includes the whole card box and the item rule sets
`box-sizing: border-box`, so padding does not change the count. Padding on the *deck* would inset the
first and last card from the content edge, exactly like padding on a grid element.

---

## Appendix

The numbers in the reference table come from a four-breakpoint implementation of this contract, verified
at fifteen viewport widths from 320 to 2560, on both a raw document and a setup page. A
seven-breakpoint page reproduces the seven-breakpoint ramp exactly, and a third page uses an
unrelated 3-breakpoint table, which is the point: the contract does not know how many breakpoints there
are. The grid was verified at thirteen widths from 375 to 3840. The checks covered track count, track
width, gap, full span, span 2, a start in every breakpoint with three or more tracks, the subgrid
offsets, the nesting reset, and the footer example: a 6 / 6 row whose right half is a subgrid of three
2-track cells, checked on both routes at the four design widths (viewports 390 / 783 / 1039 / 1455) and
at every sampled width from 375 to 3840. The flex deck was verified at the same sixteen widths: the
seven-card sample held 2 / 3 / 3 / 4 cards per line with card widths of 165.5 / 224 / 296 / 304, the
trailing row landed at start, centre and end at every breakpoint, a two-hook sparse deck carried its
count through the unset breakpoints, and a row-gutter variant of 40 / 8 measured differently from the
column gutter. In that implementation:

- the config and mapping blocks, contract and matrix live in one global stylesheet, above every
  component;
- the same sheet carries the grid, item and subgrid rules, three blocks with three media queries
  between them, plus the flex deck and its item rule, and these are the only breakpoint-keyed rules
  in the file;
- **there is no ancestor container.** Every section's direct child gets one of the six classes once, at
  setup, from a default pass; a block that needs another width replaces it from its own `decorate`
  function. An element with no class fills its parent, which is the one failure mode to watch;
- a section opts in from the component that owns it, because authors cannot add classes;
- spans and starts come from the component, as inline custom properties;
- `html { scrollbar-gutter: stable }` reserves the classic scrollbar space, so `clientWidth`, and
  therefore every measured width, is `viewport − 15` from the first paint instead of depending on
  content height. The breakpoint still flips on the *viewport*, which is one scrollbar above the same
  `clientWidth`, and the reference table is indexed by viewport width for that reason;
- the tables are generated from the breakpoint table, so the document never transcribes a measured
  number by hand;
- self-checking probe pages reproduce those tables and fail loudly if a number drifts.

The last point is the most valuable part of the setup. A width contract is easy to state and easy to
break silently:
a one-token edit to a breakpoint table shifts every measurement by 8 or 16px with no error anywhere. A
page that re-derives the expected numbers from the breakpoint table and compares them with
`getBoundingClientRect` turns that drift into a red cell. The generator covers the other half, because a
stale table in the documentation is the same failure, one step further from the browser.

### CSS variables reference

**Config** — design data, declared once in `:root`. Nothing else assigns these.

| Variable | Purpose |
|---|---|
| `--grid-<breakpoint>-config-content-width` | content width `C`, literal px |
| `--grid-<breakpoint>-config-side-margin` | side margin `M`, literal px |
| `--grid-<breakpoint>-config-columns` | column count `N` |
| `--grid-<breakpoint>-config-gutter` | gutter `G`, literal px |
| `--grid-<breakpoint>-config-row-gutter` | row gap between flex rows, literal px; defaults to `G` |

**Layout** — the values the stylesheet reads.

| Variable | Assigned in | Purpose |
|---|---|---|
| `--layout-content-width` | mapping block | `C` for the current breakpoint |
| `--layout-side-margin` | mapping block | `M` for the current breakpoint |
| `--layout-columns` | mapping block | `N` for the current breakpoint |
| `--layout-gutter` | mapping block | `G` for the current breakpoint |
| `--layout-row-gutter` | mapping block | the flex deck's `row-gap`; `G` when no `rowGutter` is supplied |
| `--layout-content-width-max` | base of the mapping block | `C` of the largest breakpoint; the cap for `fluid` |
| `--layout-side-margin-max` | base of the mapping block | `M` of the largest breakpoint |
| `--layout-width-min` | contract, then matrix | the element's min-width; `auto` unless the class sets one |
| `--layout-width-max` | contract, then matrix | the element's max-width; `none` unless the class sets one |
| `--layout-span-<breakpoint>` | component, inline | tracks the item spans in that breakpoint |
| `--layout-start-<breakpoint>` | component, inline | start line, 1-based; `auto` when unset |
| `--layout-span-fallback` | grid and subgrid | span used when no hook matches: full row in a grid, 1 track in a subgrid |
| `--layout-flex-count-<breakpoint>` | component, inline | cards per line in that breakpoint; unset inherits the nearest smaller |
| `--layout-flex-align-<breakpoint>` | component, inline or alignment class | trailing-row alignment; unset inherits the nearest smaller, `start` at the base |
| `--layout-flex-count` | flex deck | the resolved count the item basis reads |
| `--layout-flex-justify` | flex deck | the resolved `justify-content` |
