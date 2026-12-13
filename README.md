# Layout grid studio

The `layout-grid-helpers` skill plus the interactive studio that visualises it.
The studio measures real rendered widths inside an iframe, and the generator
turns a breakpoint config into layout CSS.

- Live page: <https://ppeou-gendigital.github.io/tools/layout-grid-studio/>
- Agent entry point:
  <https://ppeou-gendigital.github.io/tools/layout-grid-studio/AGENTS.md>
- Branch: `tool/layout-grid-studio`
- Remote: <https://github.com/ppeou-gendigital/tools.git>

## What is here

```text
.
├── README.md                         # this file
├── AGENTS.md                         # merge into a project's AGENTS.md
├── .github/workflows/
│   └── deploy-layout-studio-pages.yml # verifies, generates, publishes to gh-pages
├── layout-grid-helpers/              # the skill: move to .opencode/skills/layout-grid-helpers/
│   ├── SKILL.md                      # the workflow
│   ├── references/
│   │   ├── layout-system.md          # condensed canonical rules + composition table
│   │   ├── intake-and-conventions.md # Confluence intake, validation, framework adapters
│   │   ├── verification.md           # sampled widths, assertions, probe usage
│   │   └── layout-helper-full.md     # the complete source document, offline copy
│   ├── scripts/
│   │   ├── layout-core.mjs           # shared validation, derived values, CSS
│   │   └── generate-layout.mjs       # zero-dependency CLI wrapper
│   └── templates/
│       ├── breakpoints.example.json  # config shape
│       ├── probe.html                # standalone self-check page template
│       ├── agents.md                 # AGENTS.md template published with the page
│       ├── llms.txt                  # index template published with the page
│       ├── studio.html               # page shell the generator fills
│       ├── studio.bundle.js          # prebuilt React + Mantine view, inlined
│       ├── studio.bundle.css         # Mantine styles, inlined
│       └── studio.bundle.meta.json   # what built the bundle
└── studio/                           # build-time React source, never shipped
    ├── package.json
    ├── vite.config.js
    ├── postcss.config.cjs
    ├── index.html                    # Vite dev harness
    ├── scripts/
    │   ├── build.mjs                 # writes the three template bundles
    │   └── check.mjs                 # verifies the committed bundle is current
    └── src/                          # App, island, cards, panel, theme, styles
```

## Install

1. Move the skill folder:

   ```sh
   mkdir -p .opencode/skills
   cp -R layout-grid-helpers .opencode/skills/layout-grid-helpers
   ```

2. Open `AGENTS.md` and merge its **Layout and grid** section into the
   project `AGENTS.md` (or into a closer `AGENTS.md` for the package that owns
   the layout styles).

3. Confirm the Confluence MCP server is available. The skill asks for a design
   spec page and reads it with `confluence_getContent`. Without the MCP it asks
   the developer to paste the table.

4. Smoke-test the generator with the example config:

   ```sh
   cd .opencode/skills/layout-grid-helpers
   node scripts/generate-layout.mjs templates/breakpoints.example.json --target css
   node scripts/generate-layout.mjs templates/breakpoints.example.json --target probe --out probe.out.html
   node scripts/generate-layout.mjs templates/breakpoints.example.json --target studio --out studio.out.html
   open probe.out.html studio.out.html
   ```

   The studio's React source needs a build only when you change the UI, not to
   use the skill:

   ```sh
   cd studio
   npm install
   npm run dev      # http://localhost:5173, same app, live reload
   npm run build    # rewrites layout-grid-helpers/templates/studio.bundle.*
   npm run check    # fails if the committed bundle is stale
   ```

## Publishing

`.github/workflows/deploy-layout-studio-pages.yml` runs on every push to
`tool/layout-grid-studio` that touches `studio/`, `layout-grid-helpers/`, or the
workflow itself:

1. `verify` installs `studio/`, runs `npm run check`, and generates both agent
   documents into a temp dir, so a stale bundle or a broken template blocks the
   deploy.
2. `deploy` generates the page and the agent documents from
   `layout-grid-helpers/templates/breakpoints.example.json` and publishes them
   to `gh-pages/layout-grid-studio/`:

   | File | Source |
   |---|---|
   | `index.html` | `--target studio` |
   | `AGENTS.md` | `--target agents` (contract, tables, and the full CSS) |
   | `llms.txt` | `--target llms` (pointers) |
   | `REFERENCE.md` | a copy of `references/layout-helper-full.md` |

   The page head carries `<link rel="alternate" type="text/markdown">` so an
   agent that fetches the HTML can find `AGENTS.md`.
3. The publish uses `keep_files: true` and the same concurrency group as the
   `aics` Storybook deploy, so neither deploy wipes the other's folder.

The page is served by the repository's existing legacy Pages build at
<https://ppeou-gendigital.github.io/tools/layout-grid-studio/>. Because the
branch root has `.nojekyll`, the `.md` and `.txt` files are served raw
(`text/markdown`, `text/plain`), which is what an agent needs.

To publish by hand (or if Actions is unavailable):

```sh
node layout-grid-helpers/scripts/generate-layout.mjs \
  layout-grid-helpers/templates/breakpoints.example.json \
  --target studio --out dist/index.html
node layout-grid-helpers/scripts/generate-layout.mjs \
  layout-grid-helpers/templates/breakpoints.example.json \
  --target agents --out dist/AGENTS.md
node layout-grid-helpers/scripts/generate-layout.mjs \
  layout-grid-helpers/templates/breakpoints.example.json \
  --target llms --out dist/llms.txt
cp layout-grid-helpers/references/layout-helper-full.md dist/REFERENCE.md

git fetch origin gh-pages
git worktree add --detach ../pages origin/gh-pages
rm -rf ../pages/layout-grid-studio
mkdir -p ../pages/layout-grid-studio
cp dist/index.html dist/AGENTS.md dist/llms.txt dist/REFERENCE.md \
  ../pages/layout-grid-studio/
cd ../pages
git add layout-grid-studio
git commit -m "Deploy layout grid studio"
git push origin HEAD:gh-pages
```

## Design notes

- The generator is deterministic. The generated CSS is never hand-edited; you
  change the JSON and regenerate. That is what keeps the measured tables from
  drifting.
- The rules and invariants live in `references/layout-system.md`. The complete
  original document is bundled at `references/layout-helper-full.md`, so the
  skill works offline and without Confluence access.
- Conventions are inputs, not edits: prefix, breakpoint names, the four token
  namespaces, class-name templates, and the target stylesheet all live in the
  config.
- `templates/probe.html` is a template that the generator fills with the real
  config and generated CSS. The generator's `--target probe` writes the ready
  file.
- `templates/studio.html` is only the page shell. The generator inlines the
  current config, `layout-core.mjs`, and the prebuilt React view
  (`studio.bundle.js` + `studio.bundle.css`), so the page still has no network
  dependency and the preview uses the same formulas as the CLI. The bundle is
  built from `studio/` with the same React 19 + Mantine 9 stack as the
  AEM Jump extension; `npm run check` there catches a stale bundle.
- The flex deck is generated from the same rows: counts and trailing-row
  alignment are breakpoint hooks on the deck (`--flex-<bp>-count`,
  `--flex-<bp>-justify`), and `rowGutter` is a separate per-breakpoint value
  that only the deck reads. The studio preview shows the same seven-card deck
  under all six width classes on a 2 · 3 · 3 · 4 ramp — centre, per-breakpoint
  mix, and end — and reports the live count, trailing-row position, and card
  width. Two of those decks also carry a per-breakpoint row gap
  (8 / 16 / 24 / 32) as a worked override.
- The studio opens preview-first: viewport controls sit in a black capsule that
  floats over the top of the stage, and the editor lives in a floating card
  behind the bottom-right button. The card is non-modal, inset from the viewport
  edges, and never resizes the stage, so the slider and presets stay usable
  while editing.
- The probe measures inside an iframe, so it can check any viewport width
  without resizing the browser window, and it reads the real
  `innerWidth − clientWidth` scrollbar width rather than assuming 15px.
