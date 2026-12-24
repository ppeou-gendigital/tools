import { getCore } from './core.js'

// The preview is a document of its own: only the demo stylesheet and the CSS
// the core generates. Mantine never leaks into the measured frame. Every node
// that reports a width carries an empty .demo-w slot; the studio fills it.
const clamp = (value, min, max) => Math.min(Math.max(value, min), max)

// The row gap shown on the demo decks that opt in with [data-row-gutter]. The
// deck reads --layout-row-gutter on itself, so a scoped rule at the same
// design widths is enough to give one deck its own per-breakpoint rhythm
// without touching the config. Extra breakpoints fall back to the column gap.
const ROW_GUTTER_RAMP = [8, 16, 24, 32]
const rowGutters = (cfg) => cfg.breakpoints.map((bp, i) => ROW_GUTTER_RAMP[i] ?? bp.gutter)

const scrollbarSize = (cfg) => Math.max(0, Math.round(Number(cfg.scrollbar) || 0))

/**
 * The frame emulates the scrollbar the config declares: a classic scrollbar of
 * exactly `scrollbar` px while the generated CSS reserves the gutter, and none
 * at all at 0 or with the option off. Styling ::-webkit-scrollbar opts into
 * classic scrollbars, so `scrollbar-gutter` can reserve space even where the
 * platform overlays them. Preview-only: the generated stylesheet carries none
 * of these rules. Firefox cannot set an exact width, so there the frame keeps
 * the platform scrollbar; the island prints what the frame really measured.
 */
function scrollbarCss(cfg) {
  const size = scrollbarSize(cfg)
  if (cfg.options.includeScrollbarGutter && size > 0) {
    return [
      // No `scrollbar-width` here: once it is set, Chrome ignores
      // ::-webkit-scrollbar and falls back to the platform bar, which on macOS
      // hides its thumb until you scroll.
      'html{overflow-y:scroll;scrollbar-gutter:stable}',
      `::-webkit-scrollbar{width:${size}px}`,
      '::-webkit-scrollbar-track{background:#e9eef6;box-shadow:inset 1px 0 0 #c9d3e3}',
      '::-webkit-scrollbar-thumb{background:#aab8cc;border:3px solid #e9eef6;border-radius:9px}',
    ].join('')
  }
  // No reservation: the frame is the full viewport, as on an overlay platform.
  return 'html{scrollbar-width:none;-ms-overflow-style:none}::-webkit-scrollbar{width:0;display:none}'
}

export function demoCss(cfg) {
  const v = cfg.namespaces.layout
  const rg = rowGutters(cfg)
  return [
    'html,body{margin:0;padding:0}',
    // Painted stand-in for the reserved band: a browser can reserve the scrollbar
    // and still draw nothing at rest. The width comes from the measured
    // reservation, so an overlay platform paints none.
    'html::after{content:"";position:fixed;top:0;right:0;bottom:0;width:var(--demo-gutter,0);background:#e9eef6;box-shadow:inset 1px 0 0 #c9d3e3;pointer-events:none}',
    // The measured width inside the frame must be `viewport − scrollbar`, the
    // same number the generated CSS assumes, on every platform.
    scrollbarCss(cfg),
    "body{font:12px/1.45 system-ui,-apple-system,'Segoe UI',sans-serif;color:#111827;background:#fff}",
    '.demo-page{padding-block:6px}',
    // Section chrome: a chip, a title, and a deck. Each block carries its own
    // accent and a faint tint, so sections read as separate bands.
    '.demo-block{--sec:#0f172a;padding-block:16px 18px}',
    '.demo-block[data-num="02"]{--sec:#2563eb;background:#f2f7fd}',
    '.demo-block[data-num="03"]{--sec:#7c3aed;background:#f6f2fd}',
    '.demo-block[data-num="04"]{--sec:#b45309;background:#fdf5ea}',
    '.demo-block[data-num="05"]{--sec:#0e7490;background:#f1fafc}',
    '.demo-block + .demo-block{border-top:2px solid var(--sec)}',
    `.demo-section{width:min(var(--${v}-content-width),100%);margin:0 auto}`,
    '.demo-sec-head{display:flex;align-items:center;gap:9px}',
    '.demo-sec-num{display:inline-flex;align-items:center;justify-content:center;min-width:24px;height:22px;padding:0 7px;border:0;border-radius:999px;background:var(--sec);color:#fff;font-size:10px;font-weight:700;letter-spacing:.06em;font-variant-numeric:tabular-nums;box-sizing:border-box}',
    '.demo-sec-title{font-size:14px;font-weight:700;letter-spacing:-.01em;color:#0f172a}',
    '.demo-deck{margin:3px 0 0;padding-left:33px;font-size:10.5px;line-height:1.4;color:#64748b}',
    `.demo-title{width:min(var(--${v}-content-width),100%);margin:9px auto 0;font-size:10px;letter-spacing:.05em;text-transform:uppercase;color:#6b7280}`,
    '.demo-title .demo-w{margin-left:6px}',
    // Sub-sections are separated by whitespace, not by cards: no background,
    // radius, box, or colored edge. The grid stays flush so the measured width
    // never changes.
    '.demo-sample{margin-block:24px 0}',
    '.demo-band > .demo-title,.demo-band-inner > .demo-title{width:100%;box-sizing:border-box;margin-top:0;color:#334155;font-weight:600}',
    '.demo-sample > .demo-title{width:100%;box-sizing:border-box;margin:0;padding:1px 0 7px;color:#475569;font-weight:600}',
    // Each case inside a helper gets a small caption so the grid below it is
    // self-explanatory now that a helper holds several grids.
    '.demo-case{margin:16px 0 5px;font-size:9.5px;line-height:1.3;letter-spacing:.05em;text-transform:uppercase;color:#64748b}',
    // The full-bleed band is background only. No inline padding: a width class
    // owns its border box, so inline padding would eat the content width.
    '.demo-band{background:#e8edf6;padding-block:8px;margin-block:10px 0}',
    '.demo-band-inner{background:#fff;padding-block:6px;outline:1px solid #d7deea}',
    // Fallback when options.includeGrid is off: plain width boxes, no grid.
    // Square corners, no colored edge; rows are separated by spacing.
    '.demo-box{height:30px;margin-block:12px;background:#fff;outline:1px solid #dbe3ef}',
    '.demo-box,.demo-cell{display:flex;align-items:center;gap:4px;min-width:0}',
    '.demo-cell{min-height:30px;background:#eef7ee;outline:1px solid #9ecf9e;font-size:11px;color:#14532d;overflow:hidden}',
    '.demo-tag{flex:0 1 auto;min-width:0;padding:6px 8px;font-size:11px;color:#1f2937;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.demo-w{flex:0 0 auto;margin-right:8px;font-size:10px;font-weight:600;color:#64748b;font-variant-numeric:tabular-nums;white-space:nowrap}',
    // The faint stripes are the tracks. They line up with the grid's own columns
    // because both read the breakpoint-mapped --columns and --gutter.
    `.demo-grid{margin-block:3px;--demo-track:calc((100% - (var(--${v}-columns) - 1) * var(--${v}-gutter)) / var(--${v}-columns));background-image:repeating-linear-gradient(to right,rgba(15,23,42,.055) 0 var(--demo-track),transparent var(--demo-track) calc(var(--demo-track) + var(--${v}-gutter)))}`,
    '.demo-cell[data-tone="blue"]{background:#e7f2fd;outline-color:#93bce8;color:#1e3a8a}',
    '.demo-cell[data-tone="violet"]{background:#f3ecfb;outline-color:#c1a8e8;color:#4c1d95}',
    '.demo-cell[data-tone="amber"]{background:#fdf3e4;outline-color:#e3bd85;color:#7c2d12}',
    '.demo-cell .demo-tag{color:inherit}',
    '.demo-cell .demo-w{color:inherit;opacity:.72}',
    '.demo-sg{background:rgba(29,78,216,.055);outline:1px dashed rgba(29,78,216,.35)}',
    '.demo-sg > .demo-cell{background:#fff;color:#1e3a8a}',
    '.demo-flex-item{display:flex;align-items:center;justify-content:flex-start;min-height:34px;padding:0 8px;background:#fff;outline:1px solid #94a3b8;font-size:11px;font-weight:600;color:#0f172a}',
    '.demo-flex[data-tone="cyan"] > .demo-flex-item{background:#f4fbfe;outline-color:#7cc4d8;color:#155e75}',
    '.demo-flex[data-tone="violet"] > .demo-flex-item{background:#f7f2fd;outline-color:#b9a2e4;color:#4c1d95}',
    '.demo-flex[data-tone="amber"] > .demo-flex-item{background:#fdf7ec;outline-color:#e0bd8b;color:#7c2d12}',
    '.demo-flex-meta{font-weight:600;color:#0e7490}',
    // The density demo shows exactly one cell per live track: each breakpoint
    // hides the cells past its column count instead of wrapping them.
    ...cfg.breakpoints.map((bp, index) => {
      const rule = `.demo-tracks > .demo-cell{display:none}.demo-tracks > :nth-child(-n+${bp.columns}){display:flex}`
      return index === 0 ? rule : `@media (min-width: ${bp.designWidth}px){\n${rule}\n}`
    }),
    // Row-gutter demo: the opted-in decks carry 8 / 16 / 24 / 32 by overriding
    // the resolved property at each design width, which is how one deck gets a
    // vertical rhythm different from the config's rowGutter.
    ...cfg.breakpoints.map((bp, index) => {
      const rule = `.demo-flex[data-row-gutter]{--${v}-row-gutter:${rg[index]}px}`
      return index === 0 ? rule : `@media (min-width: ${bp.designWidth}px){\n${rule}\n}`
    }),
    '.demo-filler{height:120px}',
  ].join('\n')
}

/**
 * One inline style per cell carrying every breakpoint's span (and start, when
 * given), so the demo reflows by media query exactly like real markup. Both
 * values are clamped to the breakpoint's column count, and start + span may
 * never pass the last track.
 */
function hooks(cfg, spanFor, startFor) {
  const g = cfg.namespaces.grid
  return cfg.breakpoints
    .map((bp, index) => {
      const span = clamp(Math.round(spanFor(bp, index)), 1, bp.columns)
      const decls = [`--${g}-${bp.name}-span:${span}`]
      if (startFor) {
        const start = clamp(Math.round(startFor(bp, span, index)), 1, bp.columns - span + 1)
        decls.push(`--${g}-${bp.name}-start:${start}`)
      }
      return decls.join(';')
    })
    .join(';')
}

/**
 * Turn a mix of weights (a 12-column idea like [4, 3, 5]) into integer spans
 * for the current column count. Floors first, then the leftover tracks go to
 * the cells with the largest fractional part, so the row fills exactly when it
 * can. Below the cell count (three cells at two columns) each cell still gets
 * one track and the row wraps — no span may be zero or overflow a track.
 */
function distribute(columns, weights) {
  const total = weights.reduce((sum, weight) => sum + weight, 0)
  const raw = weights.map((weight) => (columns * weight) / total)
  const spans = raw.map((value) => Math.max(1, Math.floor(value)))
  const filled = spans.reduce((sum, span) => sum + span, 0)
  if (filled > columns) return spans.map(() => 1)
  const order = raw
    .map((value, index) => ({
      index,
      fraction: value - Math.floor(value),
      weight: weights[index],
    }))
    .sort((a, b) => b.fraction - a.fraction || b.weight - a.weight || a.index - b.index)
  for (let left = columns - filled, i = 0; left > 0; left -= 1, i += 1) {
    spans[order[i % order.length].index] += 1
  }
  return spans
}

/** The spans of one cell in a weighted mix, one declaration per breakpoint. */
function mixHooks(cfg, weights, index) {
  const g = cfg.namespaces.grid
  return cfg.breakpoints
    .map((bp) => {
      const span = distribute(bp.columns, weights)[index]
      return `--${g}-${bp.name}-span:${clamp(span, 1, bp.columns)}`
    })
    .join(';')
}

function cell(cfg, label, { tone, hooks: style, live } = {}) {
  const attrs = [tone ? ` data-tone="${tone}"` : '', style ? ` style="${style}"` : ''].join('')
  // A live label is rewritten by the studio at the active breakpoint, so a span
  // demo never carries a stale number. The label is the widest breakpoint's
  // span: the value the row shows before the first measurement, and the 12-col
  // reading the caption describes.
  const tag = live ? `<span class="demo-span">${label}</span>` : label
  return (
    `<div class="${cfg.names.cell} demo-cell demo-measure"${attrs}>` +
    `<span class="demo-tag">${tag}</span><b class="demo-w"></b>` +
    '</div>'
  )
}

export function demoBody(cfg) {
  const core = getCore()
  const names = cfg.names
  const tones = ['blue', undefined, 'violet', 'amber']
  // The mixes are authored as 12-column shares. Use the widest breakpoint for
  // the no-script fallback label, so the first paint reads "span 4", not "1".
  const baseColumns = Math.max(...cfg.breakpoints.map((bp) => bp.columns))

  const mix = (weights) => {
    const base = distribute(baseColumns, weights)
    return weights
      .map((_, index) =>
        cell(cfg, `span ${base[index]}`, {
          tone: tones[index],
          hooks: mixHooks(cfg, weights, index),
          live: true,
        }),
      )
      .join('\n')
  }

  const section = (num, title, deck) =>
    [
      '<div class="demo-section">',
      `<div class="demo-sec-head"><span class="demo-sec-num">${num}</span><span class="demo-sec-title">${title}</span></div>`,
      `<p class="demo-deck">${deck}</p>`,
      '</div>',
    ].join('\n')

  // A numbered band: the section header plus its rows. Padding is block-only so
  // the width classes inside still see the full frame as their containing block.
  const block = (num, title, deck, items) =>
    [
      `<div class="demo-block" data-num="${num}">`,
      section(num, title, deck),
      ...items,
      '</div>',
    ].join('\n')

  // Each helper owns the width; the grid inside only divides it. The mixes are
  // uneven on purpose, so the rows are visually distinct and the track maths is
  // visible at a glance.
  const spreads = {
    staticWidth: [4, 3, 5],
    fluidWidth: [5, 7],
    fullWidth: [2, 4, 6],
    staticBleed: [3, 3, 6],
    fluidBleed: [1, 3, 8],
    fullBleed: [4, 8],
  }

  const parts = ['<div class="demo-page">']

  // 01 — the width classes themselves: six plain boxes, one per helper, each
  // reporting its resolved width. Nothing else competes with the measurement.
  const boxes = core.WIDTH_KEYS.map(
    (key) =>
      `<div class="demo-box ${names[key]} demo-measure"><span class="demo-tag">${core.WIDTH_LABELS[key]}</span><b class="demo-w"></b></div>`,
  )
  parts.push(
    block('01', 'six width classes', 'one box per helper · the number is the rendered width', boxes),
  )

  if (cfg.options.includeGrid) {
    // Spans are fractions of the breakpoint's column count, never fixed
    // numbers: 1/3 is span 4 at 12 columns, 2 at 6, and 1 at 2.
    const thirds = hooks(cfg, (bp) => bp.columns / 3)
    const twoThirds = hooks(cfg, (bp) => (bp.columns * 2) / 3)
    const offset = hooks(cfg, (bp) => bp.columns - 1, () => 2)
    const pinned = hooks(cfg, (bp) => bp.columns / 3, (bp, span) => bp.columns - span + 1)
    // 2-up, 3-up, 4-up as the breakpoints grow: the classic responsive card row.
    const up = hooks(cfg, (bp, index) => bp.columns / Math.min(4, index + 2))
    // 10 of 12 starting at column 2: two 5-column cells, columns 1 and 12 empty.
    const fiveOfTwelve = (bp) => Math.floor((bp.columns * 5) / 12)
    const insetAt = (bp) => Math.round(bp.columns / 12) + 1
    const fiveSpan = hooks(cfg, fiveOfTwelve)
    const fiveInset = hooks(cfg, fiveOfTwelve, insetAt)
    // Safety: a span past the last track clamps instead of overflowing.
    const overspan = hooks(cfg, (bp) => bp.columns * 2)
    // Density: one cell per track, so the live column count is visible.
    const oneTrack = hooks(cfg, () => 1)

    // A caption and its grid. The caption names the case; the grid holds the
    // cells. Section 04 passes bare strings, so its rows stay caption-free.
    const demoCase = (label, cells, gridClass) => ({ label, cells, gridClass })

    const bareThirds = [
      cell(cfg, 'bare cell — full row'),
      cell(cfg, '1/3', { tone: 'blue', hooks: thirds }),
      cell(cfg, '1/3', { tone: 'blue', hooks: thirds }),
      cell(cfg, '1/3', { tone: 'blue', hooks: thirds }),
    ].join('\n')

    const twoThirdsRow = [
      cell(cfg, '1/3', { tone: 'violet', hooks: thirds }),
      cell(cfg, '2/3', { hooks: twoThirds }),
    ].join('\n')

    const offsetRow = [cell(cfg, 'offset 1 · fill', { tone: 'amber', hooks: offset })].join('\n')

    const pinnedRow = [cell(cfg, '1/3 → end', { tone: 'violet', hooks: pinned })].join('\n')

    const upRow = [1, 2, 3, 4]
      .map((n) => cell(cfg, String(n), { tone: 'blue', hooks: up }))
      .join('\n')

    const insetPair = [
      cell(cfg, '5/12 · from col 2', { tone: 'violet', hooks: fiveInset }),
      cell(cfg, '5/12', { tone: 'violet', hooks: fiveSpan }),
    ].join('\n')

    const clampRow = [cell(cfg, 'span 20 · clamped', { tone: 'amber', hooks: overspan })].join('\n')

    const trackRow = Array.from({ length: 12 })
      .map((_, index) =>
        cell(cfg, String(index + 1), { tone: tones[index % tones.length], hooks: oneTrack }),
      )
      .join('\n')

    // Cases every helper repeats. The mix is per helper; these are shared.
    const spanCases = [
      demoCase('bare + thirds', bareThirds),
      demoCase('1/3 + 2/3', twoThirdsRow),
      demoCase('offset 1 · fill', offsetRow),
      demoCase('1/3 → end', pinnedRow),
      demoCase('2-up · 3-up · 4-up', upRow),
      demoCase('5/12 + 5/12 · start 2', insetPair),
    ]

    // One demo per width class: the composition repeats, but the helper under
    // it changes. The label inside the helper reports that helper's width.
    // Every case gets its own grid so it stays intact when the narrow
    // breakpoints reduce the tracks.
    const helperRow = (key, note, blocks) => {
      const list = (Array.isArray(blocks) ? blocks : [blocks]).map((entry) =>
        typeof entry === 'string' ? { cells: entry } : entry,
      )
      return [
        `<div class="${names[key]} demo-sample demo-measure">`,
        `<div class="demo-title">${core.WIDTH_LABELS[key]} — ${note}<b class="demo-w"></b></div>`,
        ...list.map(({ label, cells, gridClass }) =>
          [
            label ? `<div class="demo-case">${label}</div>` : '',
            `<div class="demo-grid ${names.grid}${gridClass ? ` ${gridClass}` : ''}">`,
            cells,
            '</div>',
          ].join('\n'),
        ),
        '</div>',
      ].join('\n')
    }

    // 02 — the grid under each helper: its real-world mix plus the span cases.
    // The safety and density checks appear once at the end, not per helper.
    parts.push(
      block(
        '02',
        'grids per width class',
        'the helper owns the width · spans, starts, and gutters divide it',
        [
          ...core.WIDTH_KEYS.map((key) =>
            helperRow(key, 'grid · spans · starts', [
              // The weights are the design; the studio fills the trailing total
              // for the live column count, so the caption never claims 12 at 6.
              demoCase(
                `mix <span class="demo-mix">${spreads[key].join(' + ')}</span>`,
                mix(spreads[key]),
              ),
              ...spanCases,
            ]),
          ),
          helperRow('staticWidth', 'safety · density', [
            demoCase('span 20 · clamped', clampRow),
            demoCase('one cell per track', trackRow, 'demo-tracks'),
          ]),
        ],
      ),
    )

    // 03 — the wrapper composition: a bleed paints the full band, a width class
    // inside it owns the content column. Both widths are measured.
    const layer = (bandKey, childKey, weights) =>
      [
        `<div class="${names[bandKey]} demo-band demo-measure">`,
        `<div class="demo-title">${core.WIDTH_LABELS[bandKey]} band<b class="demo-w"></b></div>`,
        `<div class="${names[childKey]} demo-band-inner demo-measure">`,
        `<div class="demo-title">${core.WIDTH_LABELS[childKey]} child<b class="demo-w"></b></div>`,
        `<div class="demo-grid ${names.grid}">`,
        mix(weights),
        '</div>',
        '</div>',
        '</div>',
      ].join('\n')

    parts.push(
      block(
        '03',
        'wrapper compositions',
        'a bleed parent paints edge to edge · a width child holds the grid',
        [
          layer('fluidBleed', 'fluidWidth', [3, 9]),
          layer('fluidBleed', 'staticWidth', [2, 4, 6]),
          layer('fullBleed', 'fluidWidth', [4, 8]),
          layer('fullBleed', 'staticWidth', [5, 7]),
        ],
      ),
    )

    // The subgrid shares the parent's tracks instead of starting new ones.
    const nestedSpan = (bp) => clamp(Math.round(bp.columns / 2), 1, bp.columns)
    const nested = hooks(cfg, nestedSpan)
    const rest = hooks(cfg, (bp) => bp.columns - nestedSpan(bp))
    // A span set on the subgrid is inherited by its children, so the children
    // state their own span; the generated child rule only covers the fallback.
    const child = hooks(cfg, () => 1)
    // The fallback row clears the inherited breakpoint spans, so the subgrid's
    // generated `--grid-span: 1` is what actually resolves for each child.
    const clearSpans = cfg.breakpoints
      .map((bp) => `--${cfg.namespaces.grid}-${bp.name}-span:initial`)
      .join(';')
    // A subgrid can also take the whole row and let its children choose spans.
    const whole = hooks(cfg, (bp) => bp.columns)
    const bandSpans = [3, 3, 6]

    const halfRow = [
      `<div class="${names.subgrid} demo-sg" style="${nested}">`,
      cell(cfg, '1', { hooks: child }),
      cell(cfg, '2', { hooks: child }),
      '</div>',
      cell(cfg, 'rest of the row', { tone: 'amber', hooks: rest }),
    ].join('\n')

    const bandBase = distribute(baseColumns, bandSpans)
    const wholeRow = [
      `<div class="${names.subgrid} demo-sg" style="${whole}">`,
      bandSpans
        .map((_, index) =>
          cell(cfg, `span ${bandBase[index]}`, {
            tone: tones[index],
            hooks: mixHooks(cfg, bandSpans, index),
            live: true,
          }),
        )
        .join('\n'),
      '</div>',
    ].join('\n')

    const fallbackRow = [
      `<div class="${names.subgrid} demo-sg" style="${nested}">`,
      cell(cfg, '1', { hooks: clearSpans }),
      cell(cfg, '2', { hooks: clearSpans }),
      '</div>',
      cell(cfg, 'rest of the row', { tone: 'amber', hooks: rest }),
    ].join('\n')

    // 04 — the nested grid gets its own section: one demo per width class, so
    // the same three subgrid behaviours are shown inside every helper.
    parts.push(
      block(
        '04',
        'subgrid',
        'a grid inside a grid · the subgrid exposes its parent’s tracks',
        [
          helperRow('staticWidth', 'half-row subgrid · two span-1 children', halfRow),
          helperRow('fluidWidth', 'full-row subgrid · children keep their spans', wholeRow),
          helperRow('fullWidth', 'children clear the span · fallback one track', fallbackRow),
          helperRow('staticBleed', 'half-row subgrid · two span-1 children', halfRow),
          helperRow('fluidBleed', 'full-row subgrid · children keep their spans', wholeRow),
          helperRow('fullBleed', 'children clear the span · fallback one track', fallbackRow),
        ],
      ),
    )
  }

  if (cfg.options.includeFlex) {
    // Seven cards on a 2 · 3 · 3 · 4 ramp: every breakpoint ends on a short row,
    // so the trailing-row alignment is visible at SM as well as XL. Counts are
    // capped at the breakpoint's tracks, like every other demo hook, and a
    // config with more breakpoints keeps climbing one card at a time.
    const maxCards = 7
    const ramp = [2, 3, 3, 4]
    const countStyle = cfg.breakpoints
      .map((bp, index) => {
        const count = clamp(ramp[index] ?? index + 1, 1, bp.columns)
        return `--${cfg.namespaces.flex}-${bp.name}-count:${count}`
      })
      .join(';')
    // Sparse on purpose: only the breakpoints that change are declared, so the
    // deck demonstrates the cumulative chain instead of four explicit hooks.
    const alignStyle = (overrides) =>
      cfg.breakpoints
        .map((bp, index) =>
          overrides[index] ? `--${cfg.namespaces.flex}-${bp.name}-justify:${overrides[index]}` : null,
        )
        .filter(Boolean)
        .join(';')

    const flexCards = Array.from({ length: maxCards }, (_, index) =>
      `<div class="${names.flexItem} demo-flex-item" data-flex-item>${index + 1}</div>`,
    ).join('\n')

    const flexDeck = (key, note, alignClass, overrides, tone, caption, rowGutter = false) => {
      const style = [countStyle, alignStyle(overrides)].filter(Boolean).join(';')
      const gaps = rowGutter ? ` · row gap ${rowGutters(cfg).join(' / ')}` : ''
      const attr = rowGutter ? ' data-row-gutter' : ''
      return [
        `<div class="${names[key]} demo-sample demo-measure">`,
        `<div class="demo-title">${core.WIDTH_LABELS[key]} — ${note}<b class="demo-w"></b></div>`,
        `<div class="demo-case">${caption}${gaps} · <span class="demo-flex-meta">7 cards</span></div>`,
        `<div class="${names.flex} ${alignClass} demo-flex" data-flex-deck${attr} data-tone="${tone}" style="${style}">`,
        flexCards,
        '</div>',
        '</div>',
      ].join('\n')
    }

    // 05 — the same seven cards under all six width classes. Each pair of
    // decks repeats the three alignment stories, so the count ramp and the
    // trailing row can be compared across the whole width matrix: the class
    // on the first and third, the per-breakpoint hooks on the second. That
    // middle deck also carries its own 8 / 16 / 24 / 32 row gap.
    const contentCases = [
      ['staticWidth', 'center · every breakpoint', names.flexCenter, [], 'cyan', 'align class'],
      [
        'fluidWidth',
        'start → center → center → end',
        names.flexStart,
        [null, 'center', null, 'end'],
        'violet',
        'align hooks per breakpoint',
        true,
      ],
      ['fullWidth', 'end · every breakpoint', names.flexEnd, [], 'amber', 'align class'],
    ]
    const bleedCases = [
      ['staticBleed', 'center · every breakpoint', names.flexCenter, [], 'cyan', 'align class'],
      [
        'fluidBleed',
        'start → center → center → end',
        names.flexStart,
        [null, 'center', null, 'end'],
        'violet',
        'align hooks per breakpoint',
        true,
      ],
      ['fullBleed', 'end · every breakpoint', names.flexEnd, [], 'amber', 'align class'],
    ]

    parts.push(
      block(
        '05',
        'flex decks',
        'seven equal cards · 2 · 3 · 3 · 4 per line · the short trailing row aligns · all six widths',
        [...contentCases, ...bleedCases].map((args) => flexDeck(...args)),
      ),
    )
  }

  parts.push('<div class="demo-filler"></div>', '</div>')
  return parts.join('\n')
}

export function buildFrameDoc(cfg) {
  const core = getCore()
  return (
    '<!doctype html><html><head><meta charset="utf-8">' +
    `<style>${demoCss(cfg)}</style>` +
    `<style>${core.generateCss(cfg)}</style>` +
    `</head><body>${demoBody(cfg)}</body></html>`
  )
}
