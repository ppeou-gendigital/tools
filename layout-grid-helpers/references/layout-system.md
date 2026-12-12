# Layout system — operational reference

Condensed from `layout-helper-full.md`. The full document is the authority for
rationale and measured numbers; this file is the working reference for intake,
generation, and composition.

## 1. Terms

- `F` — **design width**: the viewport width a breakpoint was designed at.
- `C` — **content width**: `F − 2M`, the space content may occupy.
- `M` — **side margin**: the space between the content width and the screen edge.
- `N` — **column count**: how many tracks the grid divides `C` into.
- `G` — **gutter**: the space between two tracks.
- `C_max`, `M_max` — the values of the largest breakpoint, declared once.
- `100%` always means the parent's width, which is the visible width.

A breakpoint is a media query. A media query counts the classic scrollbar; a
percentage does not. Every `F`, `C`, and `M` in the config is therefore a
**viewport** width, and the visible width is `F − s` where `s` is the platform
scrollbar (15px on Windows/Linux at 100% zoom, 0 where scrollbars overlay).

## 2. The layers

| Layer | Responsibility | Reads |
|---|---|---|
| Width classes | how wide an element is | `--layout-content-width`, `--layout-side-margin`, the two caps |
| Grid | how that width is divided | `--layout-columns`, `--layout-gutter` |
| Flex deck | how that width is split into equal cards | `--layout-flex-count-*`, `--layout-gutter`, `--layout-row-gutter` |

All three resolve from one mapping block, so a width and its division cannot disagree.
N breakpoints produce N − 1 media queries, and they appear only in the mapping
block, the grid's item rule, and the flex deck.

## 3. Config and mapping

**Config** is design data: four literal values per breakpoint, declared once in
`:root`, never reassigned.

```css
:root {
  --grid-<bp>-config-content-width: <C>px;
  --grid-<bp>-config-side-margin: <M>px;
  --grid-<bp>-config-columns: <N>;
  --grid-<bp>-config-gutter: <G>px;
}
```

**Layout** is the interface the stylesheet reads, one value per property for the
current breakpoint, assigned from config:

```css
--layout-<name>: var(--grid-<bp>-config-<name>);
```

The base breakpoint is assigned in `:root`. Every other breakpoint is a media
query at its **design width** `F = C + 2M`, in ascending order. The two caps
point at the largest breakpoint and are declared in the base block, not inside
the last query:

```css
--layout-content-width-max: var(--grid-<last>-config-content-width);
--layout-side-margin-max: var(--grid-<last>-config-side-margin);
```

Four rules:

1. **Thresholds are design widths.** Use `C + 2M`, not the spec's viewport
   column, when the two disagree. The base breakpoint never becomes a query.
2. **The caps are constants.** Declared in the base block so they exist at every
   width. Inside the last query, `fluid-width` would not cap until that query.
3. **The class layer reads `--layout-*` only.** No media query in the contract or
   matrix. Only the item rule repeats the thresholds, to switch which span hook
   it reads.
4. **No viewport unit in config.** Every `--grid-*` value is a literal px.

One breakpoint, with no media queries, is valid. `C`, `M`, `N`, `G` become
constants and the contract, matrix, and grid are unchanged.

Config and mapping use `:root`. `body` works identically, but pick one. If the app
publishes breakpoints in `rem`, convert once: `48rem` at a 16px root is `768px`.

## 4. The six width classes

| Class | min-width | max-width |
|---|---|---|
| `static-width` | `min(C, 100%)` | `C` |
| `fluid-width` | `auto` | `min(100% − 2M, C_max)` |
| `full-width` | `auto` | `100% − 2M` |
| `static-bleed` | `auto` | `C + 2M` |
| `fluid-bleed` | `auto` | `min(100%, C_max + 2M_max)` |
| `full-bleed` | `auto` | `none` |

`static` keeps the same width inside a breakpoint. `fluid` grows with the screen
until it reaches the design maximum. `full` grows with no cap. `width` leaves the
side margin outside the element; `bleed` includes both side margins in the
element's width, so a bleed is exactly two margins wider than its width
equivalent, except below the smallest design width where it clamps.

The contract states the mechanics once:

```css
/* one selector list of the six classes */
[width classes] {
  --layout-width-min: auto;   /* reset: custom properties inherit */
  --layout-width-max: none;
  box-sizing: border-box;
  inline-size: 100%;
  min-inline-size: var(--layout-width-min);
  max-inline-size: var(--layout-width-max);
  margin-inline: auto;
  padding-inline: 0;
}
```

The matrix sets only the bounds:

```css
.static-width { --layout-width-min: min(var(--layout-content-width), 100%);
                --layout-width-max: var(--layout-content-width); }
.fluid-width  { --layout-width-max: min(calc(100% - 2 * var(--layout-side-margin)),
                                        var(--layout-content-width-max)); }
.full-width   { --layout-width-max: calc(100% - 2 * var(--layout-side-margin)); }
.static-bleed { --layout-width-max: calc(var(--layout-content-width)
                                        + 2 * var(--layout-side-margin)); }
.fluid-bleed  { --layout-width-max: min(100%, calc(var(--layout-content-width-max)
                                        + 2 * var(--layout-side-margin-max))); }
.full-bleed   { --layout-width-max: none; }
```

Details that matter:

- `padding-inline: 0` is not cosmetic. The cap applies to the border box, so
  padding would come out of the content width. A width class owns the whole
  element; if the inside needs an inset, put it on a child.
- `margin-inline: auto` is the only centring mechanism. No `calc()` margins, no
  negative margins, no `transform`.
- The two variables at the top of the contract are a **reset**, not a default.
  Every class matches the contract, so every class starts from a clean pair and
  the matrix overrides only its own bounds. This is what keeps nesting correct.
- `static-width`'s floor is `min(C, 100%)`. Below `C` it gives up the fixed width
  rather than overflow. That is the WCAG 1.4.10 reflow requirement. If you need
  `C` on a narrower screen, change `C` for the first breakpoint — a design
  decision, not a CSS one.
- The variables say "width"; the declarations are `min-inline-size` and
  `max-inline-size`, so the bound rotates with the writing mode.

Two nesting combinations remain non-idempotent: `fluid` inside `fluid` applies
the side margin twice, and `static` inside anything narrower gives up its fixed
width because of the floor.

## 5. Applying a width class

> **The class goes on an element whose parent is at least as wide as the widest
> width it can take.**

`margin-inline: auto` centres by distributing the leftover space. An element
wider than its parent has no leftover, so the autos collapse and the overflow goes
right. In EDS that means the section's direct child: the block wrapper or
`.default-content-wrapper`, whose parent already spans the screen. Never one
level lower (`div.section > div > div` is a block name in EDS).

**The default is a class, applied once.** One pass gives every section's direct
child `fluid-width` unless it already carries one of the six. A block that needs
another width claims its own wrapper in its `decorate` function, replacing the
default.

Because the class is on the element, exactly one width applies:

- a block never writes `max-width: none` or resets a wrapper's padding — there is
  no ancestor rule to undo;
- an unclassed wrapper is edge-to-edge, which is the failure mode the default
  pass exists to prevent;
- if the page wraps everything in an outer `max-width` container, the classes cap
  at that container, not at the visible width. Remove the wrapper for those
  sections or move the class above it.

A bleed carries no padding by design. The block inside owns its inset, or the
text touches the screen edge.

## 6. The grid

Three class names: the grid and two kinds of item.

| Class | Role |
|---|---|
| `.l-grid` (or prefix) | the grid — one per divided block |
| `.l-grid__cell` | an item that fills the tracks it spans |
| `.l-grid__subgrid` | an item that is also a grid, exposing its parent's tracks |

The `__` is deliberate: a cell means nothing outside a grid, so it is a BEM
element. The width classes are standalone because each is a complete width.

```css
.l-grid {
  /* reset, not default — custom properties inherit */
  --layout-start-<bp>: initial;   /* one per breakpoint */
  --layout-span-<bp>: initial;    /* one per breakpoint */

  /* an unset span means the breakpoint's whole count */
  --layout-span-fallback: var(--layout-columns);

  display: grid;
  grid-template-columns: repeat(var(--layout-columns), minmax(0, 1fr));
  column-gap: var(--layout-gutter);
}
```

Two choices matter:

- **`minmax(0, 1fr)`, not `1fr`.** A bare `1fr` track floors at `min-content`, so
  one long unbreakable string pushes the grid past its container.
  `minmax(0, 1fr)` plus `min-inline-size: 0` on the items makes overflow
  impossible.
- **`column-gap`, not padding on cells.** The gap sits between tracks, so the row
  closes on `C` exactly. Padding on cells would inset the outer edges and break
  the alignment.

The grid carries **no media query**. It ships `column-gap` only, no `row-gap`:
horizontal gap is a breakpoint value, vertical rhythm belongs to the block
around the grid. A wrapping grid adds `row-gap` from its own class:

```css
.card-deck { row-gap: var(--layout-gutter); }
```

Never imitate the row gap with `padding-block` on cells: padding is inside the
track, so the cells stop lining up with everything above and below.

## 7. Spans and starts

Items are placed by breakpoint-keyed custom properties, set inline or from the
component that owns the item — never as modifier classes.

| Hook | Meaning | Unset |
|---|---|---|
| `--layout-span-<bp>` | tracks the item covers | `--layout-span-fallback` |
| `--layout-start-<bp>` | track line it starts on, 1-based | `auto` |

```css
.l-grid__cell,
.l-grid__subgrid {
  min-inline-size: 0;
  grid-column: var(--layout-start-<base>, auto)
             / span var(--layout-span-<base>, var(--layout-span-fallback));
}

@media (min-width: <F of next>) {
  .l-grid__cell,
  .l-grid__subgrid {
    grid-column: var(--layout-start-<next>, auto)
               / span var(--layout-span-<next>, var(--layout-span-fallback));
  }
}
```

The fallback is `--layout-span-fallback`, which the grid sets to the current
count and a subgrid sets to `1` on its children. It is not a stored count. That
prevents two failures:

- an overridden column count (a seven-track area, a nested deck) still spans the
  current count, not the base count;
- inside a 6-track half, "full row" means six, not twelve.

Read the rules together:

- **An unset span means a full row.** Two bare cells stack, they do not take two
  tracks. A row is a deliberate act.
- **A span counts tracks, not fractions.** `6` is a full row at MD (6 tracks) and
  half at LG (12).
- **Nothing carries across a breakpoint.** A span is not a ratio; set the hook
  per breakpoint wherever the meaning must hold.
- **A span larger than the breakpoint's count creates implicit tracks** and
  sideways scroll. Check every span against each `N`; leave narrow breakpoints
  unset so they fall back to a full row.
- **An explicit start is unsafe in a narrow breakpoint** for the same reason.
  Starts are the exception, set only where the count can hold them.

The width of a spanning item:

```text
span n  →  n × track + (n − 1) × G        track = (C − (N − 1) × G) / N
```

## 8. Subgrid

A subgrid is an item and a grid. It joins its parent's track list instead of
starting a new grid at its own width:

```css
.l-grid__subgrid {
  display: grid;
  grid-template-columns: subgrid;
  row-gap: var(--layout-gutter);
}

.l-grid__subgrid > * {
  --layout-span-fallback: 1;
}
```

Without the item placement, an element with `display: grid` inside a grid
auto-places into one track and `subgrid` spans one track, which looks broken.

The second rule goes on the **children**, not the subgrid. A custom property is
inherited by descendants, so putting it on the subgrid would also change the
subgrid's own span fallback in the parent. On `> *` it reaches exactly the
children that need it: an unset child spans one track, while the subgrid keeps
its full-row default.

Use subgrid when alignment must survive nesting: a card's inner rows against the
page's tracks, a footer's columns, a media object whose text starts on the same
line as the section above. A plain nested grid is right when the inner block only
needs an even split, because it divides the cell.

## 9. Flex decks

A flex deck divides a width into equal cards with a per-breakpoint count. Use it
instead of the grid when the count is designed but the cards do not have to land
on the page's tracks.

| Class | Role |
|---|---|
| `.l-flex` | the deck |
| `.l-flex__item` | a card — explicit, because a deck may hold non-card children |
| `.l-flex--start` / `--center` / `--end` | base alignment shorthand |

Hooks, set inline by the component:

| Hook | Meaning | Unset |
|---|---|---|
| `--layout-flex-count-<bp>` | cards per line | nearest smaller breakpoint; `1` at the base |
| `--layout-flex-align-<bp>` | trailing-row alignment | nearest smaller; `start` at the base |

```css
.l-flex {
  --layout-flex-count-<bp>: initial;   /* one per breakpoint */
  --layout-flex-align-<bp>: initial;   /* one per breakpoint */
  --layout-flex-count: var(--layout-flex-count-<base>, 1);
  --layout-flex-justify: var(--layout-flex-align-<base>, start);

  display: flex;
  flex-wrap: wrap;
  row-gap: var(--layout-row-gutter);
  column-gap: var(--layout-gutter);
  justify-content: var(--layout-flex-justify);
}

@media (min-width: <F of next>) {
  .l-flex {
    --layout-flex-count: var(--layout-flex-count-<next>, var(--layout-flex-count-<base>, 1));
    --layout-flex-justify: var(--layout-flex-align-<next>, var(--layout-flex-align-<base>, start));
  }
}

.l-flex > .l-flex__item {
  box-sizing: border-box;
  min-inline-size: 0;
  flex: 0 1 calc((100% - (var(--layout-flex-count) - 1) * var(--layout-gutter))
                 / var(--layout-flex-count) - 0.02px);
}
```

Details:

- **Counts are cumulative.** Set only the breakpoints where the count changes.
  A count above the breakpoint's `N` is legal but stops matching the grid.
- **Items opt in.** `.l-flex > .l-flex__item` keeps captions and buttons in the
  same deck out of the card maths.
- **`flex: 0 1`, not `1 1`.** A growing card fills the trailing free space and
  there is nothing left to align.
- **The 0.02px reserve** absorbs subpixel rounding so the nth card cannot wrap on
  a full line.
- **Alignment is `justify-content`, per line.** Only a short trailing line has
  free space; a full line does not move. `start`/`end` are logical, so RTL mirrors.
- **Row gutter is separate.** `rowGutter` in the JSON defaults to `G` and maps to
  `--layout-row-gutter`; the grid and subgrid do not read it.
- **Nesting resets both hook families.** A deck placed directly inside an item
  needs its own count; to share a line, wrap it in its own `.l-flex__item`.

Worked numbers for the example config, seven cards, 2 · 3 · 3 · 4:

| BP | n | Card | Rows | Free |
|---|---|---|---|---|
| SM | 2 | 165.5 | 2 + 2 + 2 + 1 | 177.5 |
| MD | 3 | 224 | 3 + 3 + 1 | 480 |
| LG | 3 | 296 | 3 + 3 + 1 | 640 |
| XL | 4 | 304 | 4 + 3 | 336 |

## 10. Placement

Two rules make the system behave:

> **1. The grid's parent must be at least as wide as the width it should fill.**

A grid fills its parent. Put it in the section or in a width-class element and it
divides that width. Put it inside a padded card or a two-thirds column and it
divides that — correctly, and probably not what you meant.

> **2. Every direct child you care about carries `.l-grid__cell` or
> `.l-grid__subgrid`.**

An unclassed child is still a grid item: one track, normal placement. Legal, and
also how a missing class hides — one item is mysteriously narrow.

Nesting works because each `.l-grid` re-declares the span/start hooks as
`initial`, stopping inheritance at its own subtree. Write a span on the item that
should have it, never on an ancestor and never on a grid.

**One element should not be both a width class and a grid.** A width class answers
"how wide is this element"; the grid divides whatever width it is given. A grid
inside a bleed divides a width wider than `C`, so the tracks are no longer the
design's tracks. Keep grid content on a width class or on no class, unless the
wider tracks are the intent. A default pass that classes every section child will
also class a grid placed there; place the grid inside a width-class element or
exclude grids from the pass.

## 11. Composition decision table

| Intent | Reach for |
|---|---|
| Normal section / default content column | `fluid-width` |
| Long prose or an article that stays readable on 4K | `static-width` |
| Wide table or figure aligned to the content edges, no cap | `full-width` |
| Background stops at the page frame, not the screen edge | `static-bleed` |
| Edge-to-edge on a laptop, capped on a 4K display | `fluid-bleed` |
| Always edge-to-edge | `full-bleed` |
| Cards that only need to fill and wrap | component-local `repeat(auto-fit, minmax(…, 1fr))` |
| Equal cards with a designed count per breakpoint, trailing row aligned | the flex deck |
| Text/media split, card row, footer columns that must align to the design's tracks | the grid |
| Item covers several tracks | `--layout-span-<bp>` on the item |
| Item pinned to a track line | `--layout-start-<bp>` (rare) |
| Inner rows must land on the parent's tracks | `subgrid` |
| Inner block only needs an even split of its cell | plain nested grid |
| Cards in one deck with different widths | the grid, with spans |

A background that only has to reach the screen edge usually needs no width class:
a section that already spans the screen is full-width for free. Use a width class
when the content itself must be wider than the container — the section's child
gets `full-bleed` and the article inside gets the width. Reaching for a bleed just
to get a background is how you end up with full-width text.

Do not use a width class for an element inside running text (that is a `figure`
or `blockquote` style), the grid, or overlays/modals/anything positioned.

## 12. Gotchas checklist

- **Nested width classes rely on the reset.** Without the reset, a `fluid-width`
  inside `static-width` inherits the outer floor and measures the outer width.
- **A bleed cannot overflow its parent.** `inline-size: 100%` plus a `max` can
  only reduce. `static-width`'s floor is clamped too, so nothing overflows.
- **`static-width` loses its fixed width below `C`.** That is the reflow
  requirement; change `C` if the design insists.
- **A `min()` in a custom property resolves where it is used.** The floor can live
  in `--layout-width-min`; it does not need its own declaration.
- **Width uses `100%`; height uses `svh`.** Never `vw`/`dvw` for width. For
  height, `min-height: 100svh` is the safe default; `dvh` only where reflow
  during scroll is acceptable (video, canvas, map).
- **A bleed has no padding.** The content inside owns its inset.
- **A component rule on its own wrapper outranks a width class.** `.banner
  .banner-inner` is (0,2,0) and beats `.l-*` (0,1,0). With no ancestor container
  there is nothing to override; delete the rule rather than add `!important`.
- **Only an equal-or-higher specificity rule beats a width class.** A universal
  reset is not a threat. If you must reset margins, keep it tag-only inside
  `:where()`.
- **Do not read the layout variables inside a component.** `--layout-width-min`
  and `--layout-width-max` belong to the contract.
- **The contract must come before the matrix.** Same specificity, so source
  order decides. Reversed, every width becomes full-bleed silently.
- **An unclassed wrapper is edge-to-edge.** The default pass is not optional.
- **`1fr` floors at `min-content`.** Use `minmax(0, 1fr)` plus `min-inline-size:
  0` on items.
- **A nested grid's cells inherit the outer span without the reset.** Paste the
  reset with the grid.
- **Inside a subgrid, an unset span is one track only if you copied the child
  rule.**
- **A wrapping grid has no row gap unless you add one.**
- **The column count and gutter must be per breakpoint.** Setting them once at
  the base is the commonest mistake.
- **The grid divides whatever width it is given.** Check the grid's own inline
  padding before blaming the tracks.
- **A flex count above the breakpoint's `N` is legal but misaligned.** Nothing
  overflows, but the cards stop matching the adjacent grid.
- **Flex items must carry `.l-flex__item`.** The rule is opt-in so a caption in
  the same deck does not become a card.
- **A nested flex deck does not inherit the outer count.** The reset is
  deliberate; give the deck its own hooks.
- **A flex deck's row gap is `rowGutter`, not `G`.** Set `rowGutter` per
  breakpoint when the design gives one; the grid ignores it.
- **Do not remove the 0.02px reserve from the flex basis.** It is what keeps the
  nth card on the line under subpixel rounding.

## 13. Verification

See `verification.md`. Generate the width matrix with `--target tables`; never
read the reference table by eye. Use `--target probe` for the live check.
