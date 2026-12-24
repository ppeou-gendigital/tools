# Intake and conventions

How to turn a Confluence design-spec page into a validated breakpoint config,
and how to land the generated CSS in a project's architecture.

## 1. Find the spec page

Ask for the page URL or id. A Confluence URL looks like:

```text
https://confluence.example.com/spaces/SPACE/pages/123456789/Page+title
```

The id is the number after `/pages/`. Read the page with the Confluence tool in
the session:

```text
confluence_getContent({ contentId: "123456789", bodyMode: "text" })
```

Use `bodyMode: "storage"` when the table rows or codes are flattened in text.
Search first when the developer only knows the title:

```text
confluence_searchContent({ cql: 'title ~ "layout" AND space = "SPACE"', limit: 10 })
```

Record `title`, `url`, and `version` in the generated file header. If the page
changes later, the generated file says which version it came from.

If no Confluence tool is available, ask the developer to paste the table or
export the page. Do not infer values from a screenshot unless the developer
explicitly asks you to; if you do, list every number you read and ask for
confirmation before generating.

## 2. Extract the breakpoint table

You need four numbers per breakpoint:

| Needed | Common column labels |
|---|---|
| `C` content width | content width, container width, content, max content, inner width, text width |
| `M` side margin | margin, side margin, outer margin, page margin, inset, padding (outer) |
| `N` column count | columns, grid columns, tracks, cols, column count |
| `G` gutter | gutter, gap, column gap, spacing |

Also useful, but derived: `F` design width (viewport, frame width, design width)
and column width (computed; never an input).

Rules:

1. **`C` and `M` are the inputs.** `F = C + 2M`. If the page gives `F` and `C`,
   derive `M = (F − C) / 2`. If it gives `F` and `M`, derive `C = F − 2M`. If it
   gives only one of the three, ask.
2. **`C` and `M` win over the page's viewport column.** The page's viewport may
   be the device width, not the design width. In the worked example the page says
   360 but `343 + 2 × 16 = 375`; 375 is the breakpoint, 360 is the narrowest
   supported device. Report the difference and use `F`.
3. **Units.** Normalize `rem` to px (`rem × 16` unless the page states another
   root size). Percentages and viewport units in the design table are not valid
   config values; ask for the px equivalent.
4. **Ascending order.** Sort by `F`. The smallest is the base and gets no media
   query. N breakpoints produce N − 1 queries.
5. **One row per breakpoint.** Do not merge two breakpoints that share `N` or `G`;
   their thresholds still matter.
6. **Duplicate names** are rejected. If the page labels two rows "mobile", rename
   one with the developer's convention (for example `sm` and `md`).
7. **Missing columns/gutter** means the page only needs width classes. Generate
   with the grid disabled, or ask whether the grid is in scope.

### Confidence tags

Borrow the pattern from the XML-to-GDS mapping: mark each extracted row.

- **Source** — copied from the spec table or design tokens. Safe.
- **Check** — a sensible reading of a prose row. Confirm before generating.
- **Decide** — no clear value. Stop and ask; do not guess.

Only `Source` rows generate silently. `Check` rows are shown to the developer
with the derived `F`. `Decide` blocks generation.

## 3. Config shape

```json
{
  "source": {
    "title": "Checkout layout",
    "url": "https://confluence.example.com/spaces/PAY/pages/123456789/Checkout+layout",
    "version": 7
  },
  "prefix": "l",
  "namespaces": {
    "design": "design",
    "layout": "layout",
    "grid": "grid",
    "flex": "flex"
  },
  "scrollbar": 15,
  "breakpoints": [
    { "name": "sm", "label": "SM", "contentWidth": 343, "sideMargin": 16, "columns": 2, "gutter": 12 },
    { "name": "md", "label": "MD", "contentWidth": 704, "sideMargin": 32, "columns": 6, "gutter": 16 },
    { "name": "lg", "label": "LG", "contentWidth": 936, "sideMargin": 44, "columns": 12, "gutter": 24 },
    { "name": "xl", "label": "XL", "contentWidth": 1312, "sideMargin": 64, "columns": 12, "gutter": 32 }
  ],
  "options": {
    "includeGrid": true,
    "includeFlex": true,
    "includeScrollbarGutter": true
  }
}
```

`scrollbar` is the platform's classic scrollbar width: 15 on Windows and Linux,
0 where scrollbars overlay. `options.includeScrollbarGutter` emits
`html { scrollbar-gutter: stable }` so that width is reserved from the first
paint; it is skipped when `scrollbar` is 0, because an overlay platform has
nothing to reserve.

Optional per-row `rowGutter` sets the flex deck's vertical gap; it defaults to
`gutter` and never changes the grid:

```json
{ "name": "md", "label": "MD", "contentWidth": 704, "sideMargin": 32,
  "columns": 6, "gutter": 16, "rowGutter": 40 }
```

Optional:

```json
{
  "names": {
    "staticWidth": "{prefix}-static-width",
    "fluidWidth": "{prefix}-fluid-width",
    "fullWidth": "{prefix}-full-width",
    "staticBleed": "{prefix}-static-bleed",
    "fluidBleed": "{prefix}-fluid-bleed",
    "fullBleed": "{prefix}-full-bleed",
    "grid": "{prefix}-grid",
    "cell": "{prefix}-grid__cell",
    "subgrid": "{prefix}-grid__subgrid",
    "flex": "{prefix}-flex",
    "flexItem": "{prefix}-flex__item",
    "flexStart": "{prefix}-flex--start",
    "flexCenter": "{prefix}-flex--center",
    "flexEnd": "{prefix}-flex--end"
  }
}
```

`{prefix}` is replaced. Class names may contain letters, digits, `_`, and `-`.
Use `names` when the team wants BEM or a different separator; the defaults match
the reference implementation.

Every custom property is `--<namespace>-<breakpoint>-<property>`, or
`--<namespace>-<property>` once it already resolves for the current viewport.
The four namespaces say who owns the token: `namespaces.design` holds the spec,
`namespaces.layout` the resolved metrics, `namespaces.grid` the cell hooks, and
`namespaces.flex` the deck hooks. Change them only when the team already uses
those names; the rest of the system does not care.

## 4. Naming examples

| Convention | Prefix | Result |
|---|---|---|
| Reference implementation | `l` | `.l-fluid-width`, `.l-grid__cell` |
| Design system | `ds` | `.ds-fluid-width`, `.ds-grid__cell` |
| Norton LifeLock | `nl` | `.nl-fluid-width`, `.nl-grid__cell` |
| No prefix (utilities) | `` | `.fluid-width`, `.grid__cell` |

Breakpoint names are part of the item hook names (`--grid-<name>-span`), so
choose them before authors write spans. Renaming a breakpoint later stops the
old hook from applying; that edit reaches content, unlike a width-only change.

## 5. Landing the CSS

The generated file is plain CSS. Put it in one global stylesheet **above every
component**, in this order: config, mapping, contract, matrix, grid, item,
subgrid, flex. Do not split the width classes from the grid variables.

### EDS (Edge Delivery Services)

1. Add the generated CSS to `styles/styles.css`, above block styles.
2. Give every section's direct child a width class once, in the setup pass:

   ```js
   const WIDTH_CLASSES = [
     'l-static-width', 'l-fluid-width', 'l-full-width',
     'l-static-bleed', 'l-fluid-bleed', 'l-full-bleed',
   ];

   function setWidthClass(el, widthClass) {
     WIDTH_CLASSES.forEach((name) => el.classList.remove(name));
     el.classList.add(widthClass);
   }

   // default pass, after sections are built
   document.querySelectorAll('.section > div').forEach((el) => {
     if (!WIDTH_CLASSES.some((name) => el.classList.contains(name))) {
       el.classList.add('l-fluid-width');
     }
   });
   ```

3. A block that needs another width claims its wrapper in `decorate`:

   ```js
   export default function decorate(block) {
     setWidthClass(block.parentElement, 'l-full-bleed');
   }
   ```

4. Exclude grids from the default pass, or place the grid inside a width-class
   element. A grid on a bleeded wrapper divides the bleed, not `C`.
5. Re-check content added after setup (a fragment, a widget); the default pass
   does not see it.

### Vanilla / plain HTML

Add the class in markup:

```html
<section class="section">
  <div class="l-fluid-width">…</div>
</section>
```

If the page is assembled dynamically, run the default pass after assembly,
exactly as in EDS.

### Sass / SCSS

Import the generated CSS as a partial, or paste it at the top of the entry
stylesheet. Sass can consume plain CSS; do not re-implement the variables as Sass
variables, because the source of truth would split. If the project needs Sass
breakpoint variables for other components, generate them from the same JSON, but
keep the layout CSS reading the CSS custom properties.

### CSS Modules

The layout classes are global by design. Put them in a global stylesheet
(`global.css` or `styles/layout.css`), not in a `*.module.css`. Components use
the class names as strings:

```jsx
<section className="section">
  <div className="l-fluid-width">…</div>
</section>
```

If a module must reference one, use `:global(.l-fluid-width)` in the module, but
prefer the global sheet.

### Tailwind

Keep the six classes and the grid in a small global layer; they are not utilities
to be re-created with `w-[…]`. Import the generated CSS in the entry stylesheet:

```css
@import "./layout.css";
```

If the project exposes design tokens through `@theme`, map the layout variables
to the same values, but keep the contract reading `--layout-*`. Do not replace the
contract with per-utility width calculations; that loses the single mapping and
the guarantee that width and columns agree.

### Styled-components / Emotion

Import the generated CSS once at the app root and pass the class names through.
Do not interpolate the width formulas into component styles.

## 6. What to ask the developer

Ask only what the page does not answer:

1. Which Confluence page is the design spec for this project?
2. Is the grid in scope, or width classes only?
3. Which prefix and breakpoint names does the codebase use?
4. Which stylesheet owns global layout, and which architecture is it (EDS,
   vanilla, Sass, CSS Modules, Tailwind)?
5. Does the page already have an outer `max-width` container? If so, the width
   classes must live above it or the container must be removed for these
   sections.

Do not ask for values the page already states. Do not ask for a breakpoint count;
derive it. Do not ask whether to generate the measured tables; always generate
them.
